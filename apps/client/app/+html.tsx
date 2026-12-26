import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { ReactNode } from 'react';

import { colors } from '../src/ui/tokens';

// The document shell for the static web export. Expo Router's scripts and styles
// arrive through the server document context and must be rendered here.
export default function Html({ children }: { children: ReactNode }) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();

  return (
    <html {...htmlAttributes} lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>Minimal Expenses</title>
        <ScrollViewStyleReset />
        {headNodes}
        {/* Text fields draw their own focus ring. */}
        <style>{`input { outline: none; } :focus-visible:not(input) { outline: 2px solid ${colors.accent}; outline-offset: 2px; }`}</style>
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
