import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  getRoutineLogId,
  type SkincareIntroduction,
  type SkincareIntroOutcome,
  type SkincareJournalEntry,
  type SkincareMimeType,
  type SkincarePhotoLabel,
  type SkincareProduct,
  type SkincareProductDraft,
  type SkincareProductPhoto,
  type SkincareProductStatus,
  type SkincareProgressArea,
  type SkincareRoutineStep,
  type SkincareRoutineType,
  type SkincareStepResult,
  type SkincareUsageRoutineType,
} from '../types/skincare';

function clamp(str: string, max: number): string {
  return str.trim().slice(0, max);
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(val) ? val : 0);
  return Math.max(min, Math.min(max, n));
}

// ---------- Product Inventory ----------

export async function createSkincareProduct(
  uid: string,
  draft: SkincareProductDraft,
  photos: Array<{ label: SkincarePhotoLabel; mimeType: SkincareMimeType; dataUrl: string; caption?: string }> = []
): Promise<string> {
  const colPath = `users/${uid}/skincareProducts`;
  const trimmedName = clamp(draft.name, 140);
  if (!trimmedName) throw new Error('Product name is required.');

  try {
    const ref = await addDoc(collection(db, 'users', uid, 'skincareProducts'), {
      ownerId: uid,
      name: trimmedName,
      brand: clamp(draft.brand, 100),
      category: draft.category,
      productType: clamp(draft.productType, 80),
      ingredients: clamp(draft.ingredients, 4000),
      description: clamp(draft.description, 1500),
      usageInstructions: clamp(draft.usageInstructions, 1500),
      purchaseDate: clamp(draft.purchaseDate, 10),
      openingDate: clamp(draft.openingDate, 10),
      expiryDate: clamp(draft.expiryDate, 10),
      notes: clamp(draft.notes, 1500),
      status: draft.status,
      photoCount: Math.min(12, photos.length),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const p of photos.slice(0, 12)) {
      await addDoc(collection(db, 'users', uid, 'skincareProductPhotos'), {
        ownerId: uid,
        productId: ref.id,
        label: p.label,
        mimeType: p.mimeType,
        dataUrl: p.dataUrl,
        caption: clamp(p.caption || '', 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
}

export async function updateSkincareProduct(
  uid: string,
  productId: string,
  draft: SkincareProductDraft,
  photoCount: number
): Promise<void> {
  const docPath = `users/${uid}/skincareProducts/${productId}`;
  const trimmedName = clamp(draft.name, 140);
  if (!trimmedName) throw new Error('Product name is required.');

  try {
    await updateDoc(doc(db, 'users', uid, 'skincareProducts', productId), {
      name: trimmedName,
      brand: clamp(draft.brand, 100),
      category: draft.category,
      productType: clamp(draft.productType, 80),
      ingredients: clamp(draft.ingredients, 4000),
      description: clamp(draft.description, 1500),
      usageInstructions: clamp(draft.usageInstructions, 1500),
      purchaseDate: clamp(draft.purchaseDate, 10),
      openingDate: clamp(draft.openingDate, 10),
      expiryDate: clamp(draft.expiryDate, 10),
      notes: clamp(draft.notes, 1500),
      status: draft.status,
      photoCount: clampInt(photoCount, 0, 12),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function updateSkincareProductStatus(
  uid: string,
  productId: string,
  status: SkincareProductStatus
): Promise<void> {
  const docPath = `users/${uid}/skincareProducts/${productId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'skincareProducts', productId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteSkincareProduct(uid: string, productId: string): Promise<void> {
  const docPath = `users/${uid}/skincareProducts/${productId}`;
  try {
    // Clean up attached product photos first
    const photoSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'skincareProductPhotos'),
        where('ownerId', '==', uid),
        where('productId', '==', productId),
        limit(20)
      )
    );
    for (const pDoc of photoSnap.docs) {
      await deleteDoc(pDoc.ref);
    }
    await deleteDoc(doc(db, 'users', uid, 'skincareProducts', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function fetchProductPhotos(uid: string, productId: string): Promise<SkincareProductPhoto[]> {
  const colPath = `users/${uid}/skincareProductPhotos`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'skincareProductPhotos'),
        where('ownerId', '==', uid),
        where('productId', '==', productId),
        limit(12)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SkincareProductPhoto, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function addProductPhoto(
  uid: string,
  product: SkincareProduct,
  photo: { label: SkincarePhotoLabel; mimeType: SkincareMimeType; dataUrl: string; caption?: string }
): Promise<string> {
  const colPath = `users/${uid}/skincareProductPhotos`;
  if (product.photoCount >= 12) {
    throw new Error('Maximum 12 photographs per product.');
  }
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'skincareProductPhotos'), {
      ownerId: uid,
      productId: product.id,
      label: photo.label,
      mimeType: photo.mimeType,
      dataUrl: photo.dataUrl,
      caption: clamp(photo.caption || '', 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid, 'skincareProducts', product.id), {
      photoCount: Math.min(12, product.photoCount + 1),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
}

export async function deleteProductPhoto(
  uid: string,
  productId: string,
  photoId: string,
  currentPhotoCount: number
): Promise<void> {
  const docPath = `users/${uid}/skincareProductPhotos/${photoId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'skincareProductPhotos', photoId));
    await updateDoc(doc(db, 'users', uid, 'skincareProducts', productId), {
      photoCount: Math.max(0, currentPhotoCount - 1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

// ---------- AM / PM / Haircare Routines ----------

export async function saveSkincareRoutine(
  uid: string,
  routineType: SkincareRoutineType,
  steps: SkincareRoutineStep[],
  notes: string
): Promise<void> {
  const docPath = `users/${uid}/skincareRoutines/${routineType}`;
  const ref = doc(db, 'users', uid, 'skincareRoutines', routineType);
  const cleanSteps = steps.slice(0, 25).map((s) => ({
    id: s.id,
    productId: s.productId,
    productName: clamp(s.productName, 140),
    stepType: clamp(s.stepType, 60),
    frequency: s.frequency,
    daysOfWeek: s.daysOfWeek.slice(0, 7),
    intervalDays: clampInt(s.intervalDays || 1, 1, 90),
    instructions: clamp(s.instructions, 500),
    waitNotes: clamp(s.waitNotes, 240),
    startDate: clamp(s.startDate, 10),
  }));

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        steps: cleanSteps,
        notes: clamp(notes, 1000),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        routineType,
        steps: cleanSteps,
        notes: clamp(notes, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function saveSkincareRoutineLog(
  uid: string,
  routineType: SkincareRoutineType,
  dateKey: string,
  stepResults: SkincareStepResult[],
  washDay: boolean,
  observations: string
): Promise<void> {
  const logId = getRoutineLogId(routineType, dateKey);
  const docPath = `users/${uid}/skincareRoutineLogs/${logId}`;
  const ref = doc(db, 'users', uid, 'skincareRoutineLogs', logId);
  const cleanResults = stepResults.slice(0, 30).map((r) => ({
    stepId: r.stepId,
    productId: r.productId,
    productName: clamp(r.productName, 140),
    status: r.status,
    usedProduct: Boolean(r.usedProduct),
    notes: clamp(r.notes, 300),
  }));

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        stepResults: cleanResults,
        washDay: Boolean(washDay),
        observations: clamp(observations, 1000),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        routineType,
        dateKey,
        stepResults: cleanResults,
        washDay: Boolean(washDay),
        observations: clamp(observations, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

// ---------- Explicit Product Usage Logs ----------

export async function createSkincareUsageLog(
  uid: string,
  input: {
    productId: string;
    productName: string;
    dateKey: string;
    timeHHMM: string;
    routineType: SkincareUsageRoutineType;
    completed: boolean;
    notes: string;
    observations: string;
  }
): Promise<string> {
  const colPath = `users/${uid}/skincareUsageLogs`;
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'skincareUsageLogs'), {
      ownerId: uid,
      productId: input.productId,
      productName: clamp(input.productName, 140),
      dateKey: input.dateKey,
      timeHHMM: clamp(input.timeHHMM, 5),
      routineType: input.routineType,
      completed: Boolean(input.completed),
      notes: clamp(input.notes, 500),
      observations: clamp(input.observations, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
}

export async function deleteSkincareUsageLog(uid: string, usageId: string): Promise<void> {
  const docPath = `users/${uid}/skincareUsageLogs/${usageId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'skincareUsageLogs', usageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

// ---------- Skin & Scalp Journal ----------

export async function createSkincareJournalEntry(
  uid: string,
  input: Omit<SkincareJournalEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const colPath = `users/${uid}/skincareJournal`;
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'skincareJournal'), {
      ownerId: uid,
      dateKey: input.dateKey,
      skinObservations: clamp(input.skinObservations, 1500),
      scalpObservations: clamp(input.scalpObservations, 1500),
      dryness: clampInt(input.dryness, 0, 10),
      oiliness: clampInt(input.oiliness, 0, 10),
      texture: clampInt(input.texture, 0, 10),
      irritation: clampInt(input.irritation, 0, 10),
      tags: input.tags.slice(0, 12).map((t) => clamp(t, 40)).filter(Boolean),
      notes: clamp(input.notes, 1500),
      photoIds: input.photoIds.slice(0, 4),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
}

export async function updateSkincareJournalEntry(
  uid: string,
  entryId: string,
  input: Omit<SkincareJournalEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const docPath = `users/${uid}/skincareJournal/${entryId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'skincareJournal', entryId), {
      dateKey: input.dateKey,
      skinObservations: clamp(input.skinObservations, 1500),
      scalpObservations: clamp(input.scalpObservations, 1500),
      dryness: clampInt(input.dryness, 0, 10),
      oiliness: clampInt(input.oiliness, 0, 10),
      texture: clampInt(input.texture, 0, 10),
      irritation: clampInt(input.irritation, 0, 10),
      tags: input.tags.slice(0, 12).map((t) => clamp(t, 40)).filter(Boolean),
      notes: clamp(input.notes, 1500),
      photoIds: input.photoIds.slice(0, 4),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteSkincareJournalEntry(uid: string, entryId: string): Promise<void> {
  const docPath = `users/${uid}/skincareJournal/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'skincareJournal', entryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

// ---------- Product Introduction Tracker ----------

export async function createSkincareIntroduction(
  uid: string,
  input: {
    productId: string;
    productName: string;
    introductionDate: string;
    plannedFrequency: string;
    initialObservations: string;
    followUpObservations: string;
    outcome: SkincareIntroOutcome;
  }
): Promise<string> {
  const colPath = `users/${uid}/skincareIntroductions`;
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'skincareIntroductions'), {
      ownerId: uid,
      productId: input.productId,
      productName: clamp(input.productName, 140),
      introductionDate: input.introductionDate,
      plannedFrequency: clamp(input.plannedFrequency, 120),
      initialObservations: clamp(input.initialObservations, 1000),
      followUpObservations: clamp(input.followUpObservations, 1500),
      outcome: input.outcome,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
}

export async function updateSkincareIntroduction(
  uid: string,
  introId: string,
  input: Pick<
    SkincareIntroduction,
    | 'productId'
    | 'productName'
    | 'introductionDate'
    | 'plannedFrequency'
    | 'initialObservations'
    | 'followUpObservations'
    | 'outcome'
  >
): Promise<void> {
  const docPath = `users/${uid}/skincareIntroductions/${introId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'skincareIntroductions', introId), {
      productId: input.productId,
      productName: clamp(input.productName, 140),
      introductionDate: input.introductionDate,
      plannedFrequency: clamp(input.plannedFrequency, 120),
      initialObservations: clamp(input.initialObservations, 1000),
      followUpObservations: clamp(input.followUpObservations, 1500),
      outcome: input.outcome,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteSkincareIntroduction(uid: string, introId: string): Promise<void> {
  const docPath = `users/${uid}/skincareIntroductions/${introId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'skincareIntroductions', introId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

// ---------- Progress Photos Gallery ----------

export async function createSkincareProgressPhoto(
  uid: string,
  input: {
    area: SkincareProgressArea;
    dateKey: string;
    mimeType: SkincareMimeType;
    dataUrl: string;
    notes: string;
  }
): Promise<string> {
  const colPath = `users/${uid}/skincareProgressPhotos`;
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'skincareProgressPhotos'), {
      ownerId: uid,
      area: input.area,
      dateKey: input.dateKey,
      mimeType: input.mimeType,
      dataUrl: input.dataUrl,
      notes: clamp(input.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colPath);
  }
}

export async function updateSkincareProgressPhoto(
  uid: string,
  photoId: string,
  input: { area: SkincareProgressArea; dateKey: string; notes: string }
): Promise<void> {
  const docPath = `users/${uid}/skincareProgressPhotos/${photoId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'skincareProgressPhotos', photoId), {
      area: input.area,
      dateKey: input.dateKey,
      notes: clamp(input.notes, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteSkincareProgressPhoto(uid: string, photoId: string): Promise<void> {
  const docPath = `users/${uid}/skincareProgressPhotos/${photoId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'skincareProgressPhotos', photoId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
