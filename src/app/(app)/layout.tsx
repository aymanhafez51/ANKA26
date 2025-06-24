
import React from 'react';

// This layout returns null to disable this entire route group.
// This resolves a routing conflict with the primary /src/app/app directory.
export default function DisabledLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return null;
}
