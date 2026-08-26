
'use client';

import { useEffect } from 'react';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

export function FirebaseErrorListener() {
  useEffect(() => {
    const handlePermissionError = (error: FirestorePermissionError) => {
      // We throw the error here so it's caught by the Next.js error boundary
      // and surfaced with full context in the development overlay.
      throw new Error(
        `FirestoreError: Missing or insufficient permissions: The following request was denied by Firestore Security Rules:\n${JSON.stringify(
          {
            operation: error.context.operation,
            path: error.context.path,
            data: error.context.requestResourceData,
          },
          null,
          2
        )}`
      );
    };

    errorEmitter.on('permission-error', handlePermissionError);
    return () => errorEmitter.off('permission-error', handlePermissionError);
  }, []);

  return null;
}
