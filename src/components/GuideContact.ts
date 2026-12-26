import React from 'react';
type GuideMessage = {
  onCreated?:(id:string)=>void;
  checkInDate?: string;
  checkOutDate?: string;
  guests?: number;
  unitName?: string;
  propertyCode?: string;
  enquiryType: 'purchase_inquiry' | 'booking_inquiry' | 'property_question' | 'experience_enquiry' | 'service_enquiry';
  subjectTitle: string;
  message: string;
  propertyId?: string;
  serviceId?: string;
  clientName?: string;
  clientPhone?: string;
  guestChannel?: import('../domain/guestRequest').GuestChannel;
};
export const GuideContact = React.createContext<{
  projects?:import('../types').PropertyComplex[];
  referenceId?:(id:string)=>string|undefined;
  linkedProject?: (
    id: string,
  ) => { propertyId: string; completed: boolean } | undefined;
  openDevelopments?: () => void;
  openBuyerProject?: (pid:string)=>void;
  openProject?: (pid: string) => void;
  authenticated: boolean;
  signIn: () => Promise<void>;
  send: (params: GuideMessage) => Promise<void>;
} | null>(null);
