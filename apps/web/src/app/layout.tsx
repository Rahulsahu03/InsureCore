import type { Metadata } from 'next';
import './globals.css';
import { Providers } from '@/components/Providers';

export const metadata: Metadata = {
  title: 'InsureCore | Digital Insurance Policy, Underwriting & Claims Platform',
  description:
    'Enterprise-grade synthetic insurance platform for quotes, policy administration, underwriting, claims adjudication, and settlement governance.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
