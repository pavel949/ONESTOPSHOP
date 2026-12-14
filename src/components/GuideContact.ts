import React from 'react';
type GuideMessage = {
  enquiryType: 'property_question' | 'experience_enquiry' | 'service_enquiry';
  subjectTitle: string;
  message: string;
  propertyId?: string;
  serviceId?: string;
};
export const GuideContact = React.createContext<{
  linkedProject?: (
    id: string,
  ) => { propertyId: string; completed: boolean } | undefined;
  openDevelopments?: () => void;
  openProject?: (pid: string) => void;
  authenticated: boolean;
  signIn: () => Promise<void>;
  send: (params: GuideMessage) => Promise<void>;
} | null>(null);
