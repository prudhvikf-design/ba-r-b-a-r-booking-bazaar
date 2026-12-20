import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileCheck2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/errors";

/** Owner uploads ID / licence documents for the admin to review. Stored privately. */
export function ApprovalDocuments({ salonId }: { salonId: string }) {
  const qc = useQueryClient();
  const current = useQuery({
    queryKey: ["owner", "approval", salonId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("admin_approval_requests")
        .select("documents, decision, reviewer_notes")
        .eq("salon_id", salonId)
        .order("submitted_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [files, setFiles] = useState<FileList | null>(null);
  const submit = useMutation({
    mutationFn: async () => {
      if (!files?.length) throw new Error("Choose at least one document");
      const paths: string[] = [];
      for (const f of Array.from(files).slice(0, 10)) {
        if (f.size > 10 * 1024 * 1024) throw new Error(`${f.name} is larger than 10 MB`);
        const ext = (f.name.split(".").pop() ?? "pdf").toLowerCase().replace(/[^a-z0-9]/g, "");
        const path = `${salonId}/${crypto.randomUUID()}.${ext || "pdf"}`;
        const { error } = await supabase.storage
          .from("salon-documents")
          .upload(path, f, { contentType: f.type });
        if (error) throw error;
        paths.push(path);
      }
      const { error } = await supabase.rpc("owner_submit_documents", {
        _salon_id: salonId,
        _paths: paths,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Documents sent for review");
      setFiles(null);
      qc.invalidateQueries({ queryKey: ["owner", "approval", salonId] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const docs = Array.isArray(current.data?.documents) ? current.data.documents.length : 0;
  return (
    <div className="mt-3 rounded-lg border border-border bg-card p-3">
      <p className="flex items-center gap-2 font-medium">
        <FileCheck2 className="size-4 text-primary" aria-hidden="true" /> Verification documents
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Upload your ID and shop licence or GST certificate (photo or PDF, up to 10). Only BaRbaR
        admins can see them.
        {docs > 0 ? ` ${docs} document(s) submitted.` : ""}
      </p>
      {current.data?.reviewer_notes && (
        <p className="mt-1 text-xs">Admin note: {current.data.reviewer_notes}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="max-w-xs"
          onChange={(e) => setFiles(e.target.files)}
          aria-label="Verification documents"
        />
        <Button size="sm" variant="hero" disabled={submit.isPending || !files?.length} onClick={() => submit.mutate()}>
          {submit.isPending ? "Uploading…" : docs > 0 ? "Replace documents" : "Submit documents"}
        </Button>
      </div>
    </div>
  );
}
