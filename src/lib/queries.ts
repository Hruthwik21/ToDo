import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { useQuery } from "@tanstack/react-query";

async function fetchOrCreateProfile(): Promise<Profile> {
  const supabase = createClient();
  const { data } = await supabase.from("profiles").select("*").maybeSingle();
  if (data) return data as Profile;

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const { data: created, error } = await supabase.from("profiles").insert({ timezone }).select().maybeSingle();
  if (error && error.code !== "23505") throw error;
  if (created) return created as Profile;

  // Lost a first-login race with another device: the row exists now.
  const { data: existing, error: readError } = await supabase.from("profiles").select("*").single();
  if (readError) throw readError;
  return existing as Profile;
}

export function useProfile() {
  return useQuery({ queryKey: ["profile"], queryFn: fetchOrCreateProfile });
}
