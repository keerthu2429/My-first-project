"use client";

import { useEffect } from "react";
import { getSessionUser, getToken, homeFor, isTokenExpired } from "../lib/auth";

// "/" sends signed-in users to their home screen and everyone else to login.
export default function Home() {
  useEffect(() => {
    const user = getSessionUser();
    window.location.replace(
      user && !isTokenExpired(getToken()) ? homeFor(user.role) : "/login"
    );
  }, []);

  return null;
}
