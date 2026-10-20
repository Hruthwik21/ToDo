"use client";

import { ItemDialog } from "@/components/ItemDialog";
import { Ring } from "@/components/Ring";
import { SkillTree } from "@/components/SkillTree";
import { useDependencies, useItemDialog, useItems, useProject, useToggleItem } from "@/lib/items";
import { projectProgress } from "@/lib/progress";
import { useParams } from "next/navigation";
import Link from "next/link";

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;
  const { data: project, isFetched: projectLoaded } = useProject(projectId);
  const { data: allItems = [] } = useItems();
  const { data: dependencies = [] } = useDependencies();
  const toggle = useToggleItem();
  const dialog = useItemDialog();

  const items = allItems.filter((i) => i.project_id === projectId);
  const deps = dependencies.filter((d) => items.some((i) => i.id === d.dependent_id || i.id === d.blocker_id));
  const { done, total, pct } = projectProgress(items);

  if (projectLoaded && !project) {
    return (
      <div className="glass mx-auto max-w-lg p-8 text-center text-sm" style={{ color: "var(--text-muted)" }}>
        Project not found.{" "}
        <Link href="/" className="underline">
          Go home
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{project?.title ?? "…"}</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
            {done} of {total} steps done
          </p>
        </div>
        <div className="flex items-center gap-4">
          <Ring value={pct} size={72} stroke={8} label="project" />
          <button
            onClick={() => dialog.create()}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white"
            style={{ background: "var(--accent)" }}
          >
            + Add step
          </button>
        </div>
      </div>

      <SkillTree
        items={items}
        dependencies={deps}
        onSelect={(item) => dialog.edit(item)}
      />

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
          Steps
        </h2>
        <div className="glass divide-y" style={{ borderColor: "var(--glass-border)" }}>
          {items.length === 0 && (
            <div className="p-6 text-center text-sm" style={{ color: "var(--text-muted)" }}>
              Add steps, or generate this project with the AI planner.
            </div>
          )}
          {items.map((it) => (
            <div key={it.id} className="flex items-start gap-3 p-3">
              <input
                type="checkbox"
                checked={it.status === "DONE"}
                onChange={(e) => toggle.mutate({ item: it, done: e.target.checked })}
                className="mt-1 h-4 w-4 shrink-0"
                aria-label={`Mark ${it.title} ${it.status === "DONE" ? "not done" : "done"}`}
              />
              <button onClick={() => dialog.edit(it)} className="min-w-0 flex-1 text-left">
                <div
                  className="truncate text-sm"
                  style={{
                    color: it.status === "DONE" ? "var(--text-muted)" : "var(--text)",
                    textDecoration: it.status === "DONE" ? "line-through" : "none",
                  }}
                >
                  {it.title}
                </div>
              </button>
            </div>
          ))}
        </div>
      </section>

      <ItemDialog open={dialog.open} item={dialog.editing} defaults={dialog.defaults} onClose={dialog.close} />
    </div>
  );
}
