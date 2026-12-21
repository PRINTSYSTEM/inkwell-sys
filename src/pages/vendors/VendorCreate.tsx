import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CreateVendorDialog } from "@/components/vendors";
import VendorListPage from "./VendorList";

export default function VendorCreatePage() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);

  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen);
    if (!isOpen) {
      navigate("/vendors", { replace: true });
    }
  };

  return (
    <>
      <VendorListPage />
      <CreateVendorDialog
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={() => navigate("/vendors", { replace: true })}
      />
    </>
  );
}
