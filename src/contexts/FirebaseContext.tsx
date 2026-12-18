import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  firestoreDb,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../firebase';
import { ActivityLog, DatabaseState, PortalMode } from '../types';

interface FirebaseContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  firestoreConnected: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  cloudActivityLogs: ActivityLog[];
  signInWithGoogle: () => Promise<User | null>;
  signOutFirebase: () => Promise<void>;
  syncPortalSnapshot: (db: DatabaseState, portalMode: PortalMode) => Promise<void>;
  pushActivityLog: (log: ActivityLog) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

const ALLOWED_TICKET_PR = new Set(['Low', 'Medium', 'High']);
const ALLOWED_TICKET_STATUS = new Set(['Open', 'In Progress', 'Resolved', 'Closed']);
const ALLOWED_LOG_CATEGORIES = new Set([
  'payment',
  'client',
  'ticket',
  'migration',
  'mikrotik',
  'system',
]);

const sanitizeId = (raw: string, fallback = 'item'): string => {
  const cleaned = String(raw || fallback).replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || fallback).slice(0, 64);
};

const clampStr = (val: string | undefined | null, maxLen: number, fallback = ''): string => {
  const raw = typeof val === 'string' ? val.trim() : '';
  return (raw || fallback).slice(0, maxLen);
};

const scopedDocId = (ownerUid: string, itemId: string): string => {
  return `${ownerUid}_${itemId}`.slice(0, 128);
};

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firestoreConnected, setFirestoreConnected] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cloudActivityLogs, setCloudActivityLogs] = useState<ActivityLog[]>([]);

  useEffect(() => {
    testFirestoreConnection().then(setFirestoreConnected);

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (user && user.emailVerified) {
        const uid = sanitizeId(user.uid);
        const userPath = `users/${uid}`;
        try {
          await setDoc(
            doc(firestoreDb, 'users', uid),
            {
              uid,
              email: clampStr(user.email, 200, 'user@amenaholdings.com'),
              displayName: clampStr(
                user.displayName || user.email?.split('@')[0],
                120,
                'ISP User'
              ),
              role: user.email === 'mamnun253888@gmail.com' ? 'admin' : 'viewer',
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.WRITE, userPath);
          } catch {
            // handled
          }
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Listen to cloud activity logs only when authenticated & verified
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setCloudActivityLogs([]);
      return;
    }

    const uid = sanitizeId(firebaseUser.uid);
    const logsQuery = query(
      collection(firestoreDb, 'activity_logs'),
      where('ownerUid', '==', uid)
    );

    const unsubscribe = onSnapshot(
      logsQuery,
      (snapshot) => {
        const items: ActivityLog[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          items.push({
            id: String(data.id || docSnap.id),
            timestamp: String(data.timestamp || ''),
            date: String(data.date || ''),
            category: (data.category as ActivityLog['category']) || 'system',
            action: String(data.action || ''),
            actor: String(data.actor || ''),
            targetId: data.targetId ? String(data.targetId) : undefined,
            targetName: data.targetName ? String(data.targetName) : undefined,
            details: String(data.details || ''),
            amount: typeof data.amount === 'number' ? data.amount : undefined,
          });
        });
        items.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
        setCloudActivityLogs(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'activity_logs');
      }
    );

    return () => unsubscribe();
  }, [authReady, firebaseUser]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  }, []);

  const signOutFirebase = useCallback(async () => {
    await signOut(auth);
  }, []);

  const pushActivityLog = useCallback(
    async (log: ActivityLog) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (!activeUser || !activeUser.emailVerified) return;

      const ownerUid = sanitizeId(activeUser.uid);
      const logId = sanitizeId(log.id);
      const docId = scopedDocId(ownerUid, logId);
      const path = `activity_logs/${docId}`;
      const todayIso = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

      try {
        const ref = doc(firestoreDb, 'activity_logs', docId);
        // Append-only collection (allow update: if false) — skip if already written
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) return;

        await setDoc(ref, {
          id: logId,
          timestamp: clampStr(log.timestamp, 40, nowIso),
          date: clampStr(log.date, 20, todayIso),
          category: ALLOWED_LOG_CATEGORIES.has(log.category) ? log.category : 'system',
          action: clampStr(log.action, 80, 'Event'),
          actor: clampStr(log.actor, 80, 'System'),
          ...(log.targetId ? { targetId: clampStr(log.targetId, 64, 'unknown') } : {}),
          ...(log.targetName ? { targetName: clampStr(log.targetName, 120, 'Target') } : {}),
          details: clampStr(log.details, 500, 'System activity recorded'),
          ...(typeof log.amount === 'number' && !Number.isNaN(log.amount)
            ? { amount: log.amount }
            : {}),
          ownerUid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [firebaseUser]
  );

  const syncPortalSnapshot = useCallback(
    async (db: DatabaseState, portalMode: PortalMode) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (!activeUser || !activeUser.emailVerified) {
        throw new Error('Please sign in with Google before syncing to Firestore.');
      }
      setSyncing(true);
      const ownerUid = sanitizeId(activeUser.uid);
      const portalDocId = scopedDocId(ownerUid, portalMode);
      const todayIso = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

      try {
        // Fetch existing owner-scoped append-only docs & closed tickets so we never trigger disallowed updates
        const [existingTxSnap, existingLogSnap, existingTicketSnap] = await Promise.all([
          getDocs(
            query(collection(firestoreDb, 'transactions'), where('ownerUid', '==', ownerUid))
          ),
          getDocs(
            query(collection(firestoreDb, 'activity_logs'), where('ownerUid', '==', ownerUid))
          ),
          getDocs(
            query(collection(firestoreDb, 'tickets'), where('ownerUid', '==', ownerUid))
          ),
        ]);

        const existingTxDocIds = new Set(existingTxSnap.docs.map((d) => d.id));
        const existingLogDocIds = new Set(existingLogSnap.docs.map((d) => d.id));
        const closedTicketDocIds = new Set(
          existingTicketSnap.docs
            .filter((d) => d.data()?.status === 'Closed')
            .map((d) => d.id)
        );

        const batch = writeBatch(firestoreDb);

        // 1. User-scoped Portal snapshot summary
        batch.set(doc(firestoreDb, 'portals', portalDocId), {
          portalId: portalMode,
          companyName: clampStr(db.set.companyName, 120, 'AMENA HOLDINGS (ISP)'),
          clientsCount: db.CL.length,
          transactionsCount: db.TX.length,
          ticketsCount: db.TK.length,
          activityLogsCount: (db.ACT || []).length,
          ownerUid,
          updatedAt: serverTimestamp(),
        });

        // 2. Sync up to 100 recent clients scoped to this ownerUid
        db.CL.slice(0, 100).forEach((client) => {
          const cid = sanitizeId(client.id);
          const clientDocId = scopedDocId(ownerUid, cid);
          batch.set(doc(firestoreDb, 'clients', clientDocId), {
            id: cid,
            name: clampStr(client.name, 120, 'Subscriber'),
            mobile: clampStr(client.mobile, 32, ''),
            zone: clampStr(client.zone, 80, 'Default'),
            pkg: clampStr(client.pkg, 60, '20 Mbps'),
            exp: clampStr(client.exp, 20, todayIso),
            bal: Number(client.bal) || 0,
            st: client.st === 'Expired' ? 'Expired' : 'Active',
            conn: client.conn === 'Online' ? 'Online' : 'Offline',
            user: clampStr(client.user, 64, cid),
            ownerUid,
            updatedAt: serverTimestamp(),
          });
        });

        // 3. Sync new transactions (append-only, up to 60)
        db.TX.slice(0, 60).forEach((tx) => {
          const tid = sanitizeId(tx.id);
          const txDocId = scopedDocId(ownerUid, tid);
          if (existingTxDocIds.has(txDocId)) return;
          batch.set(doc(firestoreDb, 'transactions', txDocId), {
            id: tid,
            date: clampStr(tx.date, 20, todayIso),
            type: clampStr(tx.type, 50, 'Renewal'),
            who: clampStr(tx.who, 120, 'Subscriber'),
            wid: clampStr(tx.wid, 64, 'unknown'),
            amount: Number(tx.amount) || 0,
            note: clampStr(tx.note, 300, ''),
            ownerUid,
            createdAt: serverTimestamp(),
          });
        });

        // 4. Sync support tickets (up to 40, skip closed immutable tickets unless admin)
        const isAdminEmail = activeUser.email === 'mamnun253888@gmail.com';
        db.TK.slice(0, 40).forEach((ticket) => {
          const tkId = sanitizeId(ticket.id);
          const ticketDocId = scopedDocId(ownerUid, tkId);
          if (!isAdminEmail && closedTicketDocIds.has(ticketDocId)) return;
          const pr = ALLOWED_TICKET_PR.has(ticket.pr) ? ticket.pr : 'Medium';
          const status = ALLOWED_TICKET_STATUS.has(ticket.status) ? ticket.status : 'Open';
          batch.set(doc(firestoreDb, 'tickets', ticketDocId), {
            id: tkId,
            subject: clampStr(ticket.subject, 200, 'Support Request'),
            cl: clampStr(ticket.cl, 64, 'unknown'),
            pr,
            status,
            note: clampStr(ticket.note, 1000, ''),
            ...(ticket.reply ? { reply: clampStr(ticket.reply, 1000, '') } : {}),
            date: clampStr(ticket.date, 20, todayIso),
            ownerUid,
            updatedAt: serverTimestamp(),
          });
        });

        // 5. Sync new activity logs (append-only, up to 50)
        (db.ACT || []).slice(0, 50).forEach((log) => {
          const lid = sanitizeId(log.id);
          const logDocId = scopedDocId(ownerUid, lid);
          if (existingLogDocIds.has(logDocId)) return;
          batch.set(doc(firestoreDb, 'activity_logs', logDocId), {
            id: lid,
            timestamp: clampStr(log.timestamp, 40, nowIso),
            date: clampStr(log.date, 20, todayIso),
            category: ALLOWED_LOG_CATEGORIES.has(log.category) ? log.category : 'system',
            action: clampStr(log.action, 80, 'Event'),
            actor: clampStr(log.actor, 80, 'Admin'),
            ...(log.targetId ? { targetId: clampStr(log.targetId, 64, 'unknown') } : {}),
            ...(log.targetName ? { targetName: clampStr(log.targetName, 120, 'Target') } : {}),
            details: clampStr(log.details, 500, 'System activity recorded'),
            ...(typeof log.amount === 'number' && !Number.isNaN(log.amount)
              ? { amount: log.amount }
              : {}),
            ownerUid,
            createdAt: serverTimestamp(),
          });
        });

        await batch.commit();
        setLastSyncedAt(new Date().toLocaleTimeString());
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `portals/${portalDocId}`);
      } finally {
        setSyncing(false);
      }
    },
    [firebaseUser]
  );

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        authReady,
        firestoreConnected,
        syncing,
        lastSyncedAt,
        cloudActivityLogs,
        signInWithGoogle,
        signOutFirebase,
        syncPortalSnapshot,
        pushActivityLog,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside a FirebaseProvider');
  }
  return ctx;
}
