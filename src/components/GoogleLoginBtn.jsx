import { useEffect } from "react";

export default function GoogleLoginButton({ onSuccess }) {
  const handleCredentialResponse = (response) => {
    if (onSuccess && response.credential) {
      onSuccess(response.credential);
    } else {
        console.error("Google login failed: No credential returned.");
    }
  };

  useEffect(() => {
    if (window.google && window.google.accounts) {
      window.google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        callback: handleCredentialResponse,
      });

      window.google.accounts.id.renderButton(
        document.getElementById("google-button"),
        { 
          theme: "outline",
          size: "large",
          type: "standard",
          shape: "rectangular",
          text: "continue_with",
          width:"300px" // Adjust width as needed
        } 
      );
    } else {
        console.log("Google script not loaded yet. Waiting...");
    }
  }, [onSuccess]);

  return <div id="google-button"></div>;
}