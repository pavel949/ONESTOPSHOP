import React from 'react';
import { createRoot } from 'react-dom/client';
import StaffAccess, { EmployeeDesk } from '../src/components/StaffAccess';
const root = createRoot(document.querySelector('#staff-test')!);
export const mount = (admin: boolean, uid: string) =>
  root.render(
    admin ? (
      <StaffAccess admin={admin} uid={uid} />
    ) : (
      <EmployeeDesk uid={uid} />
    ),
  );
