import { createClient } from "@/lib/supabase/client";
import { enqueue, isOffline } from "@/lib/outbox";
import type { Dependency, Item, ItemKind, Project } from "@/lib/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

export interface ItemDraftInput {
  id?: string;
  project_id?: string | null;
  kind: ItemKind;
  title: string;
  notes: string | null;
  start_at: string | null;
  end_at: string | null;
  due_at: string | null;
  all_day: boolean;
  rrule: string | null;
}

let cachedUserId: string | null = null;

async function getUserId(): Promise<string> {
  if (cachedUserId) return cachedUserId;
  const supabase = createClient();
  // getSession reads the locally stored session (works offline); getUser hits the network.
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session) {
    cachedUserId = sessionData.session.user.id;
    return cachedUserId;
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Not signed in");
  cachedUserId = data.user.id;
  return cachedUserId;
}

export function resetUserIdCache() {
  cachedUserId = null;
}

async function fetchItems(): Promise<Item[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("items").select("*").order("created_at", { ascending: false }).limit(2000);
  if (error) throw error;
  return data as Item[];
}

export function useItems() {
  return useQuery({ queryKey: ["items"], queryFn: fetchItems });
}

async function fetchDependencies(): Promise<Dependency[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("dependencies").select("*");
  if (error) throw error;
  return data as Dependency[];
}

export function useDependencies() {
  return useQuery({ queryKey: ["dependencies"], queryFn: fetchDependencies });
}

async function fetchProjects(): Promise<Project[]> {
  const supabase = createClient();
  const { data, error } = await supabase.from("projects").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data as Project[];
}

export function useProjects() {
  return useQuery({ queryKey: ["projects"], queryFn: fetchProjects });
}

export function useProject(projectId: string) {
  const projects = useProjects();
  const project = projects.data?.find((p) => p.id === projectId) ?? null;
  return { ...projects, data: project };
}

function patchItems(qc: ReturnType<typeof useQueryClient>, id: string, patch: Partial<Item>) {
  qc.setQueriesData<Item[]>({ queryKey: ["items"] }, (old) =>
    old?.map((it) => (it.id === id ? { ...it, ...patch } : it)),
  );
}

export function useCreateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (draft: ItemDraftInput & { id: string }) => {
      const user_id = await getUserId();
      const payload = { ...draft, user_id };
      if (isOffline()) {
        await enqueue({ type: "upsert", id: draft.id, payload });
        return draft.id; // optimistic state stays; flushed on reconnect
      }
      const supabase = createClient();
      const { error } = await supabase.from("items").upsert(payload, { onConflict: "id" });
      if (error) throw error;
      return draft.id;
    },
    onMutate: async (draft) => {
      await qc.cancelQueries({ queryKey: ["items"] });
      const optimistic: Item = {
        id: draft.id,
        user_id: "",
        project_id: draft.project_id ?? null,
        kind: draft.kind,
        title: draft.title,
        notes: draft.notes,
        start_at: draft.start_at,
        end_at: draft.end_at,
        due_at: draft.due_at,
        all_day: draft.all_day,
        rrule: draft.rrule,
        status: "TODO",
        completed_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      qc.setQueriesData<Item[]>({ queryKey: ["items"] }, (old) => (old ? [optimistic, ...old] : [optimistic]));
      return { optimisticId: draft.id };
    },
    onError: (_e, _d, ctx) => {
      if (ctx) qc.setQueriesData<Item[]>({ queryKey: ["items"] }, (old) => old?.filter((i) => i.id !== ctx.optimisticId));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["items"] }),
  });
}

export function useUpdateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<ItemDraftInput> }) => {
      if (isOffline()) {
        await enqueue({ type: "update", id, patch: patch as Record<string, unknown> });
        return id;
      }
      const supabase = createClient();
      const { error } = await supabase.from("items").update(patch).eq("id", id);
      if (error) throw error;
      return id;
    },
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: ["items"] });
      const previous = qc.getQueriesData<Item[]>({ queryKey: ["items"] });
      patchItems(qc, id, patch);
      return { previous };
    },
    onError: (_e, _d, ctx) => {
      ctx?.previous.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["items"] }),
  });
}

export function useToggleItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ item, done }: { item: Item; done: boolean }) => {
      const status = done ? "DONE" : "TODO";
      if (isOffline()) {
        await enqueue({ type: "update", id: item.id, patch: { status } });
        return item.id;
      }
      const supabase = createClient();
      const { error } = await supabase.from("items").update({ status }).eq("id", item.id);
      if (error) throw error;
      return item.id;
    },
    onMutate: async ({ item, done }) => {
      await qc.cancelQueries({ queryKey: ["items"] });
      const previous = qc.getQueriesData<Item[]>({ queryKey: ["items"] });
      patchItems(qc, item.id, {
        status: done ? "DONE" : "TODO",
        completed_at: done ? new Date().toISOString() : null,
      });
      return { previous };
    },
    onError: (error, _d, ctx) => {
      ctx?.previous.forEach(([key, data]) => qc.setQueryData(key, data));
      alert(error instanceof Error ? error.message : "Could not update item");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["items"] }),
  });
}

export function useDeleteItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (isOffline()) {
        await enqueue({ type: "delete", id });
        return id;
      }
      const { error } = await createClient().from("items").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ["items"] });
      const previous = qc.getQueriesData<Item[]>({ queryKey: ["items"] });
      qc.setQueriesData<Item[]>({ queryKey: ["items"] }, (old) => old?.filter((i) => i.id !== id));
      return { previous };
    },
    onError: (_e, _id, ctx) => {
      ctx?.previous.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["items"] }),
  });
}

export function useItemDialog() {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [defaults, setDefaults] = useState<{ date?: string }>({});

  return {
    open,
    editing,
    defaults,
    create(overrides: { date?: string } = {}) {
      setEditing(null);
      setDefaults(overrides);
      setOpen(true);
    },
    edit(item: Item) {
      setEditing(item);
      setDefaults({});
      setOpen(true);
    },
    close() {
      setOpen(false);
    },
  };
}
