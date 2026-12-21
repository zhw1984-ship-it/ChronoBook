import type { PropsWithChildren } from "react";
import { AuthProvider } from "./auth";
import "./styles.css";

export default function App({ children }: PropsWithChildren) {
  return <AuthProvider>{children}</AuthProvider>;
}
