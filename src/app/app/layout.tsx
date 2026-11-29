import React from 'react';
import SuiteTopNav from '@/components/app/SuiteTopNav';

export default function AppWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SuiteTopNav />
      {children}
    </>
  );
}
