"use client";

import { Button, Container } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Container className="max-w-md py-20 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-muted">Please try again. If the problem continues, contact support.</p>
      <Button onClick={reset} className="mt-6">Try again</Button>
    </Container>
  );
}
