"use client";

export default function RoleSelector() {
  const current = typeof window !== "undefined"
    ? new URLSearchParams(window.location.search).get("role") || localStorage.getItem("role") || "carry"
    : "carry";

  return (
    <div className="ml-auto text-xs">
      <label className="mr-2 text-muted-foreground">Role</label>
      <select
        className="rounded-md border border-border bg-card px-2 py-1"
        defaultValue={current}
        onChange={(e) => {
          const role = e.target.value;
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.set("role", role);
            localStorage.setItem("role", role);
            window.location.assign(url.toString());
          }
        }}
      >
        <option value="carry">Carry</option>
        <option value="mid">Mid</option>
        <option value="offlane">Offlane</option>
        <option value="soft">Soft support</option>
        <option value="hard">Hard support</option>
      </select>
    </div>
  );
}


