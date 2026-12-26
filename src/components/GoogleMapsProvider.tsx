import React, { useCallback, useContext, useEffect, useRef } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  APIProviderContext,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';

export const GMP_ATTRIBUTION_IDS: string[] = ['gmp_mcp_codeassist_v1_aistudio'];

const MAPS_LIBRARIES: ('places' | 'marker')[] = ['places', 'marker'];

let latchedBootstrapLocale: { language: string; region: string } | null = null;

function resolveBootstrapLocale(language: string, region: string) {
  if (!latchedBootstrapLocale) {
    latchedBootstrapLocale = { language, region };
  }
  return latchedBootstrapLocale;
}

function MapsApiStatusGuard({ onError }: { onError?: () => void }) {
  const status = useApiLoadingStatus();
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    if (
      status === APILoadingStatus.FAILED ||
      status === APILoadingStatus.AUTH_FAILURE
    ) {
      onErrorRef.current?.();
    }
  }, [status]);

  return null;
}

interface GoogleMapsProviderProps {
  apiKey: string;
  language: string;
  region: string;
  onError?: () => void;
  children: React.ReactNode;
}

export default function GoogleMapsProvider({
  apiKey,
  language,
  region,
  onError,
  children,
}: GoogleMapsProviderProps) {
  const parentContext = useContext(APIProviderContext);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const handleApiError = useCallback(() => {
    onErrorRef.current?.();
  }, []);

  if (parentContext) {
    return (
      <>
        <MapsApiStatusGuard onError={handleApiError} />
        {children}
      </>
    );
  }

  const locale = resolveBootstrapLocale(language, region);

  return (
    <APIProvider
      apiKey={apiKey}
      libraries={MAPS_LIBRARIES}
      language={locale.language}
      region={locale.region}
      onError={handleApiError}
    >
      <MapsApiStatusGuard onError={handleApiError} />
      {children}
    </APIProvider>
  );
}
