import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB raw PDF ceiling
const DEFAULT_MODEL = 'gemini-helium';

// Load Firebase projectId purely for stateless JWT verification via verifyIdToken (no IAM needed)
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      firebaseProjectId = parsed.projectId;
    }
  } catch (err) {
    console.error('Could not parse firebase-applet-config.json:', err instanceof Error ? err.message : 'Unknown error');
  }
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);
const adminAuth = getAuth(adminApp);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface AuthedRequest extends Request {
  decodedToken?: DecodedIdToken;
}

async function requireVerifiedUser(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded.email_verified !== true) {
      res.status(403).json({ error: 'A verified email account is required for AI features.' });
      return;
    }
    req.decodedToken = decoded;
    next();
  } catch (err) {
    console.error('ID token verification failed:', err instanceof Error ? err.message : String(err));
    res.status(401).json({ error: 'Your session could not be verified. Please sign out and sign back in.' });
  }
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 502,
      message:
        'Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API rate limit or quota reached. Please wait a moment and try again, or check Settings > Secrets.',
    };
  }
  if (raw.includes('INVALID_ARGUMENT') || raw.includes('400')) {
    return {
      status: 400,
      message: 'The uploaded document or request could not be processed. Try a smaller or text-readable PDF.',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach Gemini right now. Please try again in a moment.',
  };
}

function safeTrimString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function safeJsonParse<T>(text: string | undefined, fallback: T): T {
  if (!text) return fallback;
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '14mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, geminiConfigured: Boolean(getGeminiClient()) });
  });

  // 1. Extract structured GSoC roadmap from uploaded PDF (never invents requirements)
  app.post('/api/gsoc/extract-pdf', requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets to extract PDF roadmaps.',
      });
      return;
    }

    const fileName = safeTrimString(req.body?.fileName, 160) || 'gsoc-guide.pdf';
    const pdfBase64 = typeof req.body?.pdfBase64 === 'string' ? req.body.pdfBase64.trim() : '';
    const prepStart = safeTrimString(req.body?.prepStart, 10) || '2027-01-07';
    const prepEnd = safeTrimString(req.body?.prepEnd, 10) || '2027-03-30';

    if (!pdfBase64) {
      res.status(400).json({ error: 'No PDF file data received.' });
      return;
    }

    // Validate raw binary size and PDF magic header (%PDF-)
    let pdfBuffer: Buffer;
    try {
      const stripped = pdfBase64.replace(/^data:application\/pdf;base64,/i, '');
      pdfBuffer = Buffer.from(stripped, 'base64');
    } catch {
      res.status(400).json({ error: 'Invalid base64 PDF encoding.' });
      return;
    }

    if (pdfBuffer.length < 16 || pdfBuffer.length > MAX_PDF_BYTES) {
      res.status(400).json({
        error: `PDF file must be between 16 bytes and ${MAX_PDF_BYTES / (1024 * 1024)} MB.`,
      });
      return;
    }
    if (pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      res.status(400).json({ error: 'The uploaded file does not appear to be a valid PDF document.' });
      return;
    }

    const cleanBase64 = pdfBuffer.toString('base64');

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_MODEL,
        store: false,
        system_instruction: [
          'You are a careful document extraction assistant for a GSoC 2027 preparation notebook.',
          'CRITICAL ACCURACY RULES:',
          '1. Extract ONLY weekly phases, tasks, topics, milestones, deliverables, dates, and deadlines that are ACTUALLY written in the uploaded PDF.',
          '2. Do NOT invent tasks, dates, or requirements and present them as original PDF content.',
          '3. Put any helpful optional extra study tips or scheduling advice strictly inside the separate "aiSuggestions" array, never inside "originalWeeks".',
          '4. If dates are missing or ambiguous in the PDF, leave date fields as empty strings and note that clearly in "warnings".',
          `5. The user's preparation window is ${prepStart} to ${prepEnd}.`,
        ].join('\n'),
        input: [
          {
            type: 'document',
            mime_type: 'application/pdf',
            data: cleanBase64,
          },
          {
            type: 'text',
            text: `Extract the structured GSoC preparation roadmap from "${fileName}". Preserve original PDF items in "originalWeeks" and place any separate optional recommendations in "aiSuggestions".`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              documentSummary: { type: 'string' },
              warnings: {
                type: 'array',
                items: { type: 'string' },
              },
              originalWeeks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    weekNumber: { type: 'integer' },
                    title: { type: 'string' },
                    startDate: { type: 'string' },
                    endDate: { type: 'string' },
                    topics: { type: 'array', items: { type: 'string' } },
                    deliverables: { type: 'array', items: { type: 'string' } },
                    milestones: { type: 'array', items: { type: 'string' } },
                    tasks: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          title: { type: 'string' },
                          topic: { type: 'string' },
                          notes: { type: 'string' },
                          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
                          dueDate: { type: 'string' },
                          estimatedMinutes: { type: 'integer' },
                        },
                        required: ['title', 'topic', 'notes', 'priority', 'dueDate', 'estimatedMinutes'],
                      },
                    },
                  },
                  required: ['weekNumber', 'title', 'startDate', 'endDate', 'topics', 'deliverables', 'milestones', 'tasks'],
                },
              },
              aiSuggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    weekNumber: { type: 'integer' },
                    suggestion: { type: 'string' },
                    rationale: { type: 'string' },
                  },
                  required: ['weekNumber', 'suggestion', 'rationale'],
                },
              },
            },
            required: ['documentSummary', 'warnings', 'originalWeeks', 'aiSuggestions'],
          },
        },
      });

      const parsed = safeJsonParse(interaction.output_text, {
        documentSummary: '',
        warnings: ['Could not parse structured JSON from document. Please review manually or try again.'],
        originalWeeks: [],
        aiSuggestions: [],
      });

      res.json({
        fileName,
        prepStart,
        prepEnd,
        documentSummary: safeTrimString(parsed.documentSummary, 2000),
        warnings: Array.isArray(parsed.warnings)
          ? parsed.warnings.slice(0, 15).map((w) => safeTrimString(w, 400)).filter(Boolean)
          : [],
        originalWeeks: Array.isArray(parsed.originalWeeks) ? parsed.originalWeeks.slice(0, 24) : [],
        aiSuggestions: Array.isArray(parsed.aiSuggestions) ? parsed.aiSuggestions.slice(0, 24) : [],
      });
    } catch (err) {
      console.error('PDF extraction error:', err instanceof Error ? err.message : 'Unknown error');
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2. Propose balanced daily distribution for weekly GSoC tasks (never writes automatically)
  app.post('/api/gsoc/distribute-schedule', requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets to generate schedule proposals.',
      });
      return;
    }

    const weekTitle = safeTrimString(req.body?.weekTitle, 160);
    const startDate = safeTrimString(req.body?.startDate, 10);
    const endDate = safeTrimString(req.body?.endDate, 10);
    const dailyCapacityMinutes = Math.min(
      600,
      Math.max(30, Number.parseInt(String(req.body?.dailyCapacityMinutes ?? 120), 10) || 120)
    );
    const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks.slice(0, 40) : [];

    if (!startDate || !endDate || tasks.length === 0) {
      res.status(400).json({ error: 'Provide start date, end date, and at least one task to schedule.' });
      return;
    }

    const sanitizedTasks = tasks.map((t: Record<string, unknown>) => ({
      id: safeTrimString(t?.id, 128),
      title: safeTrimString(t?.title, 160),
      priority: t?.priority === 'high' || t?.priority === 'low' ? t.priority : 'medium',
      estimatedMinutes: Math.min(480, Math.max(15, Number.parseInt(String(t?.estimatedMinutes ?? 60), 10) || 60)),
      currentDueDate: safeTrimString(t?.dueDate, 10),
    }));

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_MODEL,
        store: false,
        system_instruction: [
          'You are a thoughtful study scheduler for GSoC 2027 preparation.',
          'Distribute the supplied tasks evenly across dates from startDate through endDate.',
          'Keep daily load close to or below dailyCapacityMinutes whenever possible.',
          'Do NOT invent new tasks, do NOT drop any task id, and return concise reasoning per task.',
        ].join('\n'),
        input: JSON.stringify({ weekTitle, startDate, endDate, dailyCapacityMinutes, tasks: sanitizedTasks }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              assignments: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    taskId: { type: 'string' },
                    proposedDate: { type: 'string' },
                    proposedMinutes: { type: 'integer' },
                    reason: { type: 'string' },
                  },
                  required: ['taskId', 'proposedDate', 'proposedMinutes', 'reason'],
                },
              },
            },
            required: ['summary', 'assignments'],
          },
        },
      });

      const parsed = safeJsonParse(interaction.output_text, { summary: '', assignments: [] });
      res.json({
        summary: safeTrimString(parsed.summary, 600),
        assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      });
    } catch (err) {
      console.error('Schedule distribution error:', err instanceof Error ? err.message : 'Unknown error');
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 3. Grounded GSoC AI Assistant (strictly excluded from diary data)
  app.post('/api/gsoc/assistant', requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets to use the GSoC AI Assistant.',
      });
      return;
    }

    const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-14) : [];
    if (rawMessages.length === 0) {
      res.status(400).json({ error: 'Please enter a message for the assistant.' });
      return;
    }

    const messages = rawMessages
      .map((m: Record<string, unknown>) => ({
        role: m?.role === 'assistant' ? 'assistant' : 'user',
        content: safeTrimString(m?.content, 4000),
      }))
      .filter((m: { content: string }) => m.content.length > 0);

    if (messages.length === 0) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const contextSummary = safeTrimString(req.body?.contextSummary, 6000);

    const formattedInput = messages.map((m: { role: string; content: string }) => ({
      type: m.role === 'assistant' ? ('model_output' as const) : ('user_input' as const),
      content: [{ type: 'text' as const, text: m.content }],
    }));

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_MODEL,
        store: false,
        system_instruction: [
          'You are the calm, honest, mentor-like GSoC 2027 study assistant inside meandme.',
          'You help with: explaining unfamiliar technical concepts, breaking tasks into smaller steps, recommending learning resources, reviewing weekly progress from supplied stats, understanding contribution guidelines, realistic schedule adjustments, and reviewing proposal drafts.',
          'CRITICAL RULES:',
          '- Base any progress or contribution statements strictly on the supplied user context.',
          '- NEVER fabricate commits, pull requests, achievements, or organisation requirements.',
          '- Keep tone encouraging, grounded, clear, and concise (use plain markdown headings/lists when helpful).',
          '- You do not have access to the user’s private diary.',
          contextSummary ? `\nCurrent GSoC Workspace Context (from actual saved records):\n${contextSummary}` : '',
        ].join('\n'),
        input: formattedInput,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }
      res.json({ reply });
    } catch (err) {
      console.error('Assistant error:', err instanceof Error ? err.message : 'Unknown error');
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 4. Phase 5: Extract visible product details from front/ingredient label photos
  const MAX_SKINCARE_IMAGE_BYTES = 4 * 1024 * 1024;
  const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const VALID_SKINCARE_CATEGORIES = new Set([
    'Cleanser',
    'Moisturiser',
    'Sunscreen',
    'Serum',
    'Toner',
    'Exfoliant',
    'Treatment',
    'Face mask',
    'Haircare',
    'Scalp care',
    'Other',
  ]);

  function matchesImageMagicBytes(buf: Buffer, mimeType: string): boolean {
    if (buf.length < 12) return false;
    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (mimeType === 'image/webp') {
      return (
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  }

  app.post('/api/skincare/extract-product', requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets to scan product labels.',
      });
      return;
    }

    const rawImages = Array.isArray(req.body?.images) ? req.body.images.slice(0, 4) : [];
    if (rawImages.length === 0) {
      res.status(400).json({ error: 'Please upload at least one product label photograph.' });
      return;
    }

    const validatedImages: Array<{ mimeType: string; data: string; label: string }> = [];
    for (let i = 0; i < rawImages.length; i++) {
      const item = rawImages[i] as Record<string, unknown>;
      const mimeType = safeTrimString(item?.mimeType, 40).toLowerCase();
      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Only JPEG, PNG, or WebP product photographs are supported.' });
        return;
      }
      const rawBase64 = typeof item?.dataBase64 === 'string' ? item.dataBase64.trim() : '';
      const stripped = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/i, '');
      if (!stripped) {
        res.status(400).json({ error: `Image ${i + 1} is empty or unreadable.` });
        return;
      }
      let buf: Buffer;
      try {
        buf = Buffer.from(stripped, 'base64');
      } catch {
        res.status(400).json({ error: `Image ${i + 1} has invalid encoding.` });
        return;
      }
      if (buf.length < 32 || buf.length > MAX_SKINCARE_IMAGE_BYTES) {
        res.status(400).json({ error: `Each product photograph must be under ${MAX_SKINCARE_IMAGE_BYTES / (1024 * 1024)} MB.` });
        return;
      }
      if (!matchesImageMagicBytes(buf, mimeType)) {
        res.status(400).json({ error: `Image ${i + 1} content does not match its declared ${mimeType} format.` });
        return;
      }
      const label = item?.label === 'front' || item?.label === 'ingredients' ? item.label : 'other';
      validatedImages.push({ mimeType, data: buf.toString('base64'), label });
    }

    try {
      const contentParts: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];

      validatedImages.forEach((img, idx) => {
        contentParts.push({
          type: 'text',
          text: `Photograph ${idx + 1} (user-marked as: ${img.label} label):`,
        });
        contentParts.push({
          type: 'image',
          mime_type: img.mimeType,
          data: img.data,
        });
      });

      contentParts.push({
        type: 'text',
        text: 'Read ONLY the visibly legible text printed on these product photographs and extract structured product details. If any field or ingredient is obscured, blurry, cropped, or not shown, leave it empty or incomplete and explain clearly in warnings.',
      });

      const interaction = await ai.interactions.create({
        model: DEFAULT_MODEL,
        store: false,
        system_instruction: [
          'You are a careful label transcription assistant for a personal skincare & haircare notebook.',
          'CRITICAL ACCURACY RULES:',
          '1. Transcribe ONLY product names, brands, categories, descriptions, usage instructions, and ingredient lists that are VISIBLY legible in the supplied photographs.',
          '2. NEVER guess, complete, recall from memory, or invent missing ingredients, percentages, concentrations, or directions.',
          '3. If the ingredient list is partial, blurry, angled, or absent, transcribe only the readable portion (or leave empty) and add a clear note in "warnings".',
          '4. Do NOT provide medical advice, diagnosis, safety guarantees, or shopping recommendations.',
          '5. Choose "category" strictly from the enum list; use "Other" if uncertain.',
        ].join('\n'),
        input: contentParts,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              brand: { type: 'string' },
              category: {
                type: 'string',
                enum: [
                  'Cleanser',
                  'Moisturiser',
                  'Sunscreen',
                  'Serum',
                  'Toner',
                  'Exfoliant',
                  'Treatment',
                  'Face mask',
                  'Haircare',
                  'Scalp care',
                  'Other',
                ],
              },
              productType: { type: 'string' },
              ingredients: { type: 'string' },
              description: { type: 'string' },
              usageInstructions: { type: 'string' },
              warnings: { type: 'array', items: { type: 'string' } },
            },
            required: ['name', 'brand', 'category', 'productType', 'ingredients', 'description', 'usageInstructions', 'warnings'],
          },
        },
      });

      const parsed = safeJsonParse(interaction.output_text, {
        name: '',
        brand: '',
        category: 'Other',
        productType: '',
        ingredients: '',
        description: '',
        usageInstructions: '',
        warnings: ['Could not parse structured label details from the photographs. Please enter details manually.'],
      });

      const category = VALID_SKINCARE_CATEGORIES.has(parsed.category) ? parsed.category : 'Other';
      res.json({
        name: safeTrimString(parsed.name, 140),
        brand: safeTrimString(parsed.brand, 100),
        category,
        productType: safeTrimString(parsed.productType, 80),
        ingredients: safeTrimString(parsed.ingredients, 4000),
        description: safeTrimString(parsed.description, 1500),
        usageInstructions: safeTrimString(parsed.usageInstructions, 1500),
        warnings: Array.isArray(parsed.warnings)
          ? parsed.warnings.slice(0, 10).map((w) => safeTrimString(w, 400)).filter(Boolean)
          : [],
      });
    } catch (err) {
      console.error('Skincare label extraction error:', err instanceof Error ? err.message : 'Unknown error');
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 5. Phase 5: Cosmetic Ingredient Assistant (strictly excluded from diary data & medical advice)
  app.post('/api/skincare/analyze-ingredients', requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets to use the Ingredient Assistant.',
      });
      return;
    }

    const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-14) : [];
    if (rawMessages.length === 0) {
      res.status(400).json({ error: 'Please enter a question for the ingredient assistant.' });
      return;
    }

    const messages = rawMessages
      .map((m: Record<string, unknown>) => ({
        role: m?.role === 'assistant' ? 'assistant' : 'user',
        content: safeTrimString(m?.content, 4000),
      }))
      .filter((m: { content: string }) => m.content.length > 0);

    if (messages.length === 0) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const productsContext = safeTrimString(req.body?.productsContext, 9000);

    const formattedInput = messages.map((m: { role: string; content: string }) => ({
      type: m.role === 'assistant' ? ('model_output' as const) : ('user_input' as const),
      content: [{ type: 'text' as const, text: m.content }],
    }));

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_MODEL,
        store: false,
        system_instruction: [
          'You are a calm, thoughtful cosmetic ingredient notebook assistant inside meandme.',
          'You help the user understand ingredients ONLY from the products they already own and have saved in their inventory.',
          'STRICT SAFETY & ACCURACY RULES:',
          '1. Base product-specific statements ONLY on the supplied saved ingredient lists and usage notes.',
          '2. Clearly state whenever an ingredient list is missing, empty, or appears incomplete.',
          '3. NEVER invent missing ingredients or fabricate active percentages/concentrations.',
          '4. NEVER guarantee that combining two or more products is safe for every individual.',
          '5. Highlight overlapping actives and potentially irritating combinations (e.g., stacking strong exfoliating acids, retinoids, benzoyl peroxide, or high fragrance) gently and accurately.',
          '6. Do NOT diagnose skin or scalp conditions, do NOT recommend medical treatments or prescriptions, and do NOT suggest stopping or altering medications.',
          '7. Clearly distinguish general cosmetic ingredient information from professional dermatological/medical advice.',
          '8. Do NOT give shopping recommendations, product ads, or urges to buy new products. Focus on understanding and organizing what the user already owns.',
          '9. Do NOT claim to have edited the user’s saved routines — provide suggestions strictly as readable notes for the user to review and apply themselves.',
          '10. You do not have access to the user’s private diary.',
          productsContext
            ? `\nUser's Saved Product Inventory (actual saved records):\n${productsContext}`
            : '\nNo saved products were attached to this question. Explain general cosmetic concepts carefully and remind the user to attach products or enter ingredient lists for tailored notes.',
        ].join('\n'),
        input: formattedInput,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }
      res.json({ reply });
    } catch (err) {
      console.error('Ingredient assistant error:', err instanceof Error ? err.message : 'Unknown error');
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 6. Phase 6: Weekly Emotional Insights (strictly structured emotion check-ins ONLY — NEVER diary data)
  app.post('/api/emotions/weekly-insights', requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets to generate weekly emotional insights.',
      });
      return;
    }

    const weekStart = safeTrimString(req.body?.weekStart, 10);
    const weekEnd = safeTrimString(req.body?.weekEnd, 10);
    const rawCheckins = Array.isArray(req.body?.checkins) ? req.body.checkins.slice(0, 30) : [];

    if (!weekStart || !weekEnd || rawCheckins.length === 0) {
      res.status(400).json({ error: 'At least one saved emotion check-in is needed to generate insights.' });
      return;
    }

    // Strict allow-list sanitization — explicitly rejects any diary fields if accidentally sent
    const sanitizedCheckins = rawCheckins.map((c: Record<string, unknown>) => ({
      dateKey: safeTrimString(c?.dateKey, 10),
      slot: c?.slot === 'evening' ? 'evening' : 'morning',
      primaryMood: safeTrimString(c?.primaryMood, 60),
      emotions: Array.isArray(c?.emotions)
        ? c.emotions.slice(0, 15).map((e) => safeTrimString(e, 40)).filter(Boolean)
        : [],
      intensity: Math.min(10, Math.max(1, Number.parseInt(String(c?.intensity ?? 5), 10) || 5)),
      energyLevel: Math.min(10, Math.max(1, Number.parseInt(String(c?.energyLevel ?? 5), 10) || 5)),
      triggers: safeTrimString(c?.triggers, 400),
      notes: safeTrimString(c?.notes, 600),
    }));

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_MODEL,
        store: false,
        system_instruction: [
          'You are a warm, grounded reflection assistant inside meandme. reviewing ONLY structured weekly emotion check-ins.',
          'CRITICAL SAFETY & ACCURACY RULES:',
          '1. Analyze ONLY the supplied structured emotion check-in records. Do NOT invent missing days or entries.',
          '2. NEVER diagnose, label, or infer any mental health condition, disorder, or clinical risk.',
          '3. NEVER prescribe treatments, therapy plans, or medication changes.',
          '4. Explicitly separate verifiable recorded facts (counts, recorded moods, averages, triggers the user actually typed) in "recordedFacts" from gentle, tentative reflections in "interpretations".',
          '5. Keep the tone compassionate, calm, respectful, and non-judgmental.',
          '6. You do NOT have access to the user’s private diary.',
        ].join('\n'),
        input: JSON.stringify({ weekStart, weekEnd, checkins: sanitizedCheckins }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              recordedFacts: {
                type: 'object',
                properties: {
                  frequentEmotions: { type: 'array', items: { type: 'string' } },
                  moodPatterns: { type: 'string' },
                  energyTrend: { type: 'string' },
                  morningVsEvening: { type: 'string' },
                  commonTriggers: { type: 'array', items: { type: 'string' } },
                },
                required: [
                  'frequentEmotions',
                  'moodPatterns',
                  'energyTrend',
                  'morningVsEvening',
                  'commonTriggers',
                ],
              },
              interpretations: {
                type: 'object',
                properties: {
                  positivePatterns: { type: 'string' },
                  gentleObservations: { type: 'string' },
                },
                required: ['positivePatterns', 'gentleObservations'],
              },
            },
            required: ['recordedFacts', 'interpretations'],
          },
        },
      });

      const parsed = safeJsonParse(interaction.output_text, {
        recordedFacts: {
          frequentEmotions: [],
          moodPatterns: '',
          energyTrend: '',
          morningVsEvening: '',
          commonTriggers: [],
        },
        interpretations: {
          positivePatterns: '',
          gentleObservations: 'Could not parse structured reflection from Gemini. Please try again.',
        },
      });

      res.json({
        weekStart,
        weekEnd,
        recordCount: sanitizedCheckins.length,
        recordedFacts: {
          frequentEmotions: Array.isArray(parsed.recordedFacts?.frequentEmotions)
            ? parsed.recordedFacts.frequentEmotions.slice(0, 8).map((s) => safeTrimString(s, 60)).filter(Boolean)
            : [],
          moodPatterns: safeTrimString(parsed.recordedFacts?.moodPatterns, 1000),
          energyTrend: safeTrimString(parsed.recordedFacts?.energyTrend, 800),
          morningVsEvening: safeTrimString(parsed.recordedFacts?.morningVsEvening, 800),
          commonTriggers: Array.isArray(parsed.recordedFacts?.commonTriggers)
            ? parsed.recordedFacts.commonTriggers.slice(0, 8).map((s) => safeTrimString(s, 80)).filter(Boolean)
            : [],
        },
        interpretations: {
          positivePatterns: safeTrimString(parsed.interpretations?.positivePatterns, 1000),
          gentleObservations: safeTrimString(parsed.interpretations?.gentleObservations, 1200),
        },
      });
    } catch (err) {
      console.error('Weekly emotional insights error:', err instanceof Error ? err.message : 'Unknown error');
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 7. Phase 7: Progress Insights (strictly aggregate numeric metrics — NEVER diary text, medication notes, or raw emotion notes)
  app.post('/api/progress/insights', requireVerifiedUser, async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets to generate progress insights.',
      });
      return;
    }

    const period = req.body?.period === 'monthly' ? 'monthly' : 'weekly';
    const rangeStart = safeTrimString(req.body?.rangeStart, 10);
    const rangeEnd = safeTrimString(req.body?.rangeEnd, 10);
    const rawStats = (req.body?.stats && typeof req.body.stats === 'object' ? req.body.stats : {}) as Record<string, unknown>;

    const numOrNull = (val: unknown): number | null => {
      if (val === null || val === undefined || val === '') return null;
      const n = Number(val);
      return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
    };

    if (!rangeStart || !rangeEnd) {
      res.status(400).json({ error: 'Date range is required to generate progress insights.' });
      return;
    }

    // Strict numeric allow-list: explicitly drops any accidental free-text, diary, or medication fields
    const sanitizedStats = {
      tasksDue: numOrNull(rawStats.tasksDue) ?? 0,
      tasksCompleted: numOrNull(rawStats.tasksCompleted) ?? 0,
      tasksPending: numOrNull(rawStats.tasksPending) ?? 0,
      taskCompletionPct: numOrNull(rawStats.taskCompletionPct),
      learningHours: numOrNull(rawStats.learningHours) ?? 0,
      learningSessions: numOrNull(rawStats.learningSessions) ?? 0,
      exerciseSessionsCompleted: numOrNull(rawStats.exerciseSessionsCompleted) ?? 0,
      exerciseMinutes: numOrNull(rawStats.exerciseMinutes) ?? 0,
      exerciseDaysLogged: numOrNull(rawStats.exerciseDaysLogged) ?? 0,
      stepsAvg: numOrNull(rawStats.stepsAvg),
      stepsDaysLogged: numOrNull(rawStats.stepsDaysLogged) ?? 0,
      waterAvgMl: numOrNull(rawStats.waterAvgMl),
      waterDaysLogged: numOrNull(rawStats.waterDaysLogged) ?? 0,
      skincareConsistencyPct: numOrNull(rawStats.skincareConsistencyPct),
      skincareDaysLogged: numOrNull(rawStats.skincareDaysLogged) ?? 0,
      medsTakenCount: numOrNull(rawStats.medsTakenCount) ?? 0,
      medsSkippedCount: numOrNull(rawStats.medsSkippedCount) ?? 0,
      medsConsistencyPct: numOrNull(rawStats.medsConsistencyPct),
      emotionCheckinsCount: numOrNull(rawStats.emotionCheckinsCount) ?? 0,
      emotionDaysLogged: numOrNull(rawStats.emotionDaysLogged) ?? 0,
      gsocMilestonesCompleted: numOrNull(rawStats.gsocMilestonesCompleted),
      gsocMilestonesTotal: numOrNull(rawStats.gsocMilestonesTotal),
      prevPeriod: rawStats.prevPeriod && typeof rawStats.prevPeriod === 'object'
        ? {
            tasksCompleted: numOrNull((rawStats.prevPeriod as Record<string, unknown>).tasksCompleted),
            learningHours: numOrNull((rawStats.prevPeriod as Record<string, unknown>).learningHours),
            exerciseSessionsCompleted: numOrNull((rawStats.prevPeriod as Record<string, unknown>).exerciseSessionsCompleted),
            stepsAvg: numOrNull((rawStats.prevPeriod as Record<string, unknown>).stepsAvg),
            waterAvgMl: numOrNull((rawStats.prevPeriod as Record<string, unknown>).waterAvgMl),
            emotionCheckinsCount: numOrNull((rawStats.prevPeriod as Record<string, unknown>).emotionCheckinsCount),
          }
        : null,
    };

    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_MODEL,
        store: false,
        system_instruction: [
          'You are a calm, encouraging personal growth journal companion inside meandme.',
          `You are reviewing aggregate ${period} statistics strictly derived from saved notebook counts.`,
          'CRITICAL ACCURACY, SAFETY & TONE RULES:',
          '1. Separate verifiable numeric facts ("facts") from gentle, tentative interpretations ("interpretations").',
          '2. Base every statement strictly on the supplied numbers. Never invent missing entries or treat unlogged days as failures.',
          '3. NEVER compute or mention an overall "productivity score", letter grade, or ranking.',
          '4. NEVER shame or pressure the user about missed tasks, skipped doses, or unlogged days.',
          '5. NEVER offer medical, medication, skincare, or psychological diagnoses or prescriptions.',
          '6. You do NOT have access to private diary content, medication notes, or personal emotion notes.',
          '7. Return concise, readable bullet-style sentences (3–5 facts, 2–4 gentle interpretations).',
        ].join('\n'),
        input: JSON.stringify({ period, rangeStart, rangeEnd, stats: sanitizedStats }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              facts: { type: 'array', items: { type: 'string' } },
              interpretations: { type: 'array', items: { type: 'string' } },
            },
            required: ['facts', 'interpretations'],
          },
        },
      });

      const parsed = safeJsonParse(interaction.output_text, {
        facts: [] as string[],
        interpretations: ['Could not parse structured reflection from Gemini. Please try again.'],
      });

      res.json({
        period,
        rangeStart,
        rangeEnd,
        facts: Array.isArray(parsed.facts)
          ? parsed.facts.slice(0, 8).map((s) => safeTrimString(s, 320)).filter(Boolean)
          : [],
        interpretations: Array.isArray(parsed.interpretations)
          ? parsed.interpretations.slice(0, 6).map((s) => safeTrimString(s, 360)).filter(Boolean)
          : [],
      });
    } catch (err) {
      console.error('Progress insights error:', err instanceof Error ? err.message : 'Unknown error');
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Frontend serving: Vite middleware in dev, static dist/ in prod
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`meandme. server listening on http://localhost:${PORT}`);
  });
}

void createServer();
