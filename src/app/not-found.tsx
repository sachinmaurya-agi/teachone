import { ButtonLink, Container } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="max-w-md py-20 text-center">
      <p className="text-sm font-semibold text-brand">404</p>
      <h1 className="mt-2 text-2xl font-bold">We couldn&apos;t find that page</h1>
      <p className="mt-2 text-muted">It may have moved, or you may not have access to it.</p>
      <ButtonLink href="/" className="mt-6">Back to home</ButtonLink>
    </Container>
  );
}
