type Load = { isError: boolean; refetch: () => unknown };

export function ProofingLoadNotice({ queries }: { queries: Load[] }) {
  const failed = queries.filter(q => q.isError);
  if (!failed.length) return null;
  return (
    <div role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">
      Chưa tải đủ dữ liệu bình bài. Vui lòng tải lại trước khi thao tác.
      <button type="button" className="ml-2 font-semibold underline"
        onClick={() => failed.forEach(q => void q.refetch())}>Tải lại</button>
    </div>
  );
}
