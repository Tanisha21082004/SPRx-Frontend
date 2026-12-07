import { Outlet } from "react-router-dom";
import FoundryUserProvider from "@/auth/FoundryUserProvider";

export default function App(): React.ReactElement {
  return (
    <FoundryUserProvider>
      <Outlet />
    </FoundryUserProvider>
  );
}
