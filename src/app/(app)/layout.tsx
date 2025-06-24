import React from 'react';

// This layout returns null to disable this route group.
// It resolves a routing conflict with the primary /src/app/app directory,
// which was causing the server to crash on startup.
export default function DisabledLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return null;
}
