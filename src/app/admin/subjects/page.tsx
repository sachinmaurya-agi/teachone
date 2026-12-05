import { ActionForm } from "@/components/action-form";
import { Badge, Card, CardContent, CardHeader, CardTitle, Field, Input, PageHeader, Select } from "@/components/ui";
import { createCategoryAction, createSubjectAction, toggleSubjectAction } from "@/lib/actions/admin-actions";
import { requireRole } from "@/lib/auth";
import { listSubjectCatalog } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Subjects" };

export default async function AdminSubjectsPage() {
  await requireRole(["ADMIN"]);
  const catalog = await listSubjectCatalog(true);
  return (
    <>
      <PageHeader title="Subject categories" description="Subjects are stored in the database and used everywhere — add or retire them here." />
      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>New category</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={createCategoryAction} submitLabel="Create category" resetOnSuccess>
              <Field label="Name" htmlFor="cat-name" required><Input id="cat-name" name="name" required /></Field>
              <Field label="Description" htmlFor="cat-desc"><Input id="cat-desc" name="description" /></Field>
            </ActionForm>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>New subject</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={createSubjectAction} submitLabel="Create subject" resetOnSuccess>
              <Field label="Category" htmlFor="sub-cat" required>
                <Select id="sub-cat" name="categoryId" required>
                  {catalog.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Name" htmlFor="sub-name" required><Input id="sub-name" name="name" required /></Field>
              <Field label="Description" htmlFor="sub-desc"><Input id="sub-desc" name="description" /></Field>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
      <div className="flex flex-col gap-4">
        {catalog.map((c) => (
          <Card key={c.id}>
            <CardHeader><CardTitle>{c.name}</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {c.subjects.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <span className="flex items-center gap-2">{s.name} {s.activeStatus ? null : <Badge>inactive</Badge>}</span>
                    <ActionForm action={toggleSubjectAction.bind(null, s.id, !s.activeStatus)} submitLabel={s.activeStatus ? "Deactivate" : "Activate"} submitVariant="ghost" inline />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
