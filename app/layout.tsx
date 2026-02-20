import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StoryLex",
  description: "Contextual vocabulary learning with story generation and SRS review.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
