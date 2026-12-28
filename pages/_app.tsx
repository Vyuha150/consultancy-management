/**
 * Next.js App Component
 * Loads global styles
 */

import type { AppProps } from 'next/app';
import '../index.css';

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <Component {...pageProps} />
  );
}
