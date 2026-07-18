import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Universe",
  description: "The 3D galaxy view of every repository as a star.",
};

export default function UniversePage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <h1 className="sr-only">Universe</h1>
      <p className="text-muted">The galaxy will render here.</p>
    </div>
  );
}
