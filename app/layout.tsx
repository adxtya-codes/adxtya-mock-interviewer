import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Practice Room | AI Mock Interviewer',
  description: 'Three role-specific questions, focused feedback, and a plan for your next practice interview.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
