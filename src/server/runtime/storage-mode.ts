export type StorageRuntime = {
  mode: "postgres" | "file";
  label: string;
  isProductionReady: boolean;
};

export function getStorageRuntime(): StorageRuntime {
  const repositoryMode = process.env.MEMORY_REPOSITORY ?? "prisma";

  if (repositoryMode === "prisma") {
    return {
      mode: "postgres",
      label: process.env.DATABASE_URL
        ? "Postgres persistence active"
        : "Postgres selected, DATABASE_URL missing",
      isProductionReady: Boolean(process.env.DATABASE_URL),
    };
  }

  return {
    mode: "file",
    label: "File fallback active",
    isProductionReady: false,
  };
}
