# Google OAuth runtime parity

The exact myUNO Google OAuth runtime module is mirrored here for synthetic regression testing while myUNO Actions does not start. It is not used to replace the OneStopShop GoogleAuth ADC connector. The test generates an ephemeral RSA key and verifies the actual signed JWT, fixed read-only Sheets scope, fixed audience, timeout/redirect behavior, and bounded sanitized response handling. No live Google token, service-account JSON, workbook identifier, or real data is included. This test is not proof of live Google authorization or of myUNO's required CI.
