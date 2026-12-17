"use client";

import { useState } from "react";
import { archiveCategory, restoreCategory } from "@/app/admin/equipment/action";

type CategoryItem = {
  id: string;
  name: string;
  archived: boolean;
};

type ArchiveToggleResult = {
  id: string;
  name: string;
  archived: boolean;
  success: boolean;
  error: string | null;
};

export function CategoriesTab({
  items,
  onAdd,
  onEdit,
}: {
  items: CategoryItem[];
  onAdd: () => void;
  onEdit: (cat: CategoryItem) => void;
}) {
  const [archiveResults, setArchiveResults] = useState<Record<string, ArchiveToggleResult>>({});

  const handleArchive = async (cat: CategoryItem) => {
    setArchiveResults((prev) => ({
      ...prev,
      [cat.id]: { id: cat.id, name: cat.name, archived: cat.archived, success: false, error: null },
    }));

    const action = cat.archived ? restoreCategory : archiveCategory;
    const result = await action(null, (() => {
      const fd = new FormData();
      fd.set("id", cat.id);
      return fd;
    })());

    if (result.error) {
      setArchiveResults((prev) => ({
        ...prev,
        [cat.id]: { ...prev[cat.id]!, success: false, error: result.error },
      }));
    } else {
      setArchiveResults((prev) => ({
        ...prev,
        [cat.id]: { ...prev[cat.id]!, success: true, error: null },
      }));
    }
  };

  const activeItems = items.filter((c) => !c.archived);
  const archivedItems = items.filter((c) => c.archived);

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4 mb-2">
        <div>
          <h2 className="text-[12px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Equipment categories
          </h2>
          <p className="text-xs text-muted-foreground">
            Separate from service categories · default depreciation rates configurable per category
          </p>
        </div>
        <button
          onClick={onAdd}
          className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          + Add Category
        </button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          No categories yet.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[800px] border-collapse text-left text-sm">
            <caption className="sr-only">Equipment categories</caption>
            <thead>
              <tr className="border-b border-border text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                <th scope="col" className="px-6 py-3">
                  Category Name
                </th>
                <th scope="col" className="px-6 py-3">
                  Description
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Default Depreciation
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Total Equipment Models
                </th>
                <th scope="col" className="px-6 py-3">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {activeItems.map((cat) => {
                const result = archiveResults[cat.id];
                return (
                  <tr key={cat.id} className="border-b border-border last:border-0 align-top">
                    <td className="px-6 py-4">
                      <p className="font-semibold">{cat.name}</p>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {cat.name.toLowerCase()} equipment
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="font-semibold text-foreground">17%/yr</span>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        20% salvage floor
                      </p>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="font-semibold text-foreground">0</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onEdit(cat)}
                          title="Edit category"
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"
                        >
                          Edit Category
                        </button>
                        <button
                          onClick={() => handleArchive(cat)}
                          disabled={result?.success === false || !!result?.error}
                          title={cat.archived ? "Unarchive category" : "Archive category"}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-60 ${
                            cat.archived
                              ? "bg-accent text-accent-foreground border border-accent"
                              : "bg-destructive text-white border border-destructive"
                          }`}
                        >
                          {cat.archived ? "Unarchive" : "Archive"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {archivedItems.map((cat) => {
                const result = archiveResults[cat.id];
                return (
                  <tr key={cat.id} className="border-b border-border last:border-0 align-top">
                    <td className="px-6 py-4">
                      <p className="font-medium text-muted-foreground line-through">
                        {cat.name}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground opacity-50 line-through">
                      {cat.name.toLowerCase()} equipment
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-muted-foreground line-through">17%/yr</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-muted-foreground line-through">0</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onEdit(cat)}
                          title="Edit category"
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground opacity-50 hover:bg-muted transition-colors disabled:opacity-100"
                          disabled
                        >
                          Edit Category
                        </button>
                        <button
                          onClick={() => handleArchive(cat)}
                          disabled={result?.success === false || !!result?.error}
                          title="Unarchive category"
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-60 ${
                            result?.error
                              ? "bg-destructive text-white border border-destructive opacity-50"
                              : "bg-accent text-accent-foreground border border-accent"
                          }`}
                        >
                          {result?.error ? "Failed" : "Unarchive"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
