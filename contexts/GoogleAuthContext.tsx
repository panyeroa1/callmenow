// cSpell:ignore gapi
import React, { createContext, useState, useContext, useEffect, ReactNode, useCallback, useRef } from 'react';

declare global {
  interface Window {
    gapi: any;
    google: any;
  }
}

const SCOPES = 'https://www.googleapis.com/auth/gmail.send';

interface GoogleUser {
    id: string;
    name: string;
    email: string;
    imageUrl: string;
}

interface GoogleAuthContextType {
    isSignedIn: boolean;
    user: GoogleUser | null;
    signIn: () => void;
    signOut: () => void;
}

const GoogleAuthContext = createContext<GoogleAuthContextType | undefined>(undefined);

export const useGoogleAuth = () => {
    const context = useContext(GoogleAuthContext);
    if (!context) {
        throw new Error('useGoogleAuth must be used within a GoogleAuthProvider');
    }
    return context;
};

export const GoogleAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [isSignedIn, setIsSignedIn] = useState(false);
    const [user, setUser] = useState<GoogleUser | null>(null);
    const [isClientsInitialized, setIsClientsInitialized] = useState(false);
    
    const tokenClientRef = useRef<any>(null);

    const signOut = useCallback(() => {
        if (window.gapi && window.gapi.client) {
            window.gapi.client.setToken(null);
        }
        setUser(null);
        setIsSignedIn(false);
    }, []);

    useEffect(() => {
        const initClients = async () => {
            try {
                // Fetch client secrets
                const response = await fetch('/google-client-secret.json');
                 if (!response.ok) {
                  throw new Error(`Failed to fetch google-client-secret.json: ${response.statusText}`);
                }
                const clientSecrets = await response.json();
                const CLIENT_ID = clientSecrets.web.client_id;

                // Wait for gapi (API client) to load
                await new Promise<void>((resolve, reject) => {
                    const interval = setInterval(() => {
                        if (window.gapi) {
                            clearInterval(interval);
                            resolve();
                        }
                    }, 100);
                    setTimeout(() => {
                        clearInterval(interval);
                        reject(new Error("gapi client failed to load in time."));
                    }, 5000);
                });

                // Load gapi client library and initialize it for Gmail API
                await new Promise<void>((resolve) => window.gapi.load('client', resolve));
                await window.gapi.client.init({
                    discoveryDocs: ["https://www.googleapis.com/discovery/v1/apis/gmail/v1/rest"],
                });

                // Wait for google (Identity client) to load
                await new Promise<void>((resolve, reject) => {
                    const interval = setInterval(() => {
                        if (window.google) {
                            clearInterval(interval);
                            resolve();
                        }
                    }, 100);
                     setTimeout(() => {
                        clearInterval(interval);
                        reject(new Error("Google Identity Services failed to load in time."));
                    }, 5000);
                });
                
                // Initialize Google Identity Services token client
                tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
                    client_id: CLIENT_ID,
                    scope: SCOPES,
                    redirect_uri: "https://voicedemo-125766648687.us-west1.run.app/",
                    callback: async (tokenResponse: any) => {
                        if (tokenResponse.error) {
                            console.error('Google Auth Token Error:', tokenResponse.error);
                            return;
                        }
                        
                        window.gapi.client.setToken(tokenResponse);
                        
                        try {
                            const profileRes = await window.gapi.client.gmail.users.getProfile({ userId: 'me' });
                            const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                                 headers: { 'Authorization': `Bearer ${tokenResponse.access_token}` }
                            });
                            if (!userInfoRes.ok) {
                                throw new Error("Failed to fetch user info from Google.");
                            }
                            const profile = await userInfoRes.json();
                            
                            setUser({
                                id: profile.sub,
                                name: profile.name,
                                email: profileRes.result.emailAddress,
                                imageUrl: profile.picture,
                            });
                            setIsSignedIn(true);
                        } catch (err) {
                            console.error("Error fetching user profile after sign-in:", err);
                            signOut(); // Clean up on failure
                        }
                    },
                });
                setIsClientsInitialized(true);

            } catch (err) {
                console.error('Error initializing Google clients:', err);
            }
        };
        
        initClients();

    }, [signOut]);

    const signIn = () => {
        if (isClientsInitialized && tokenClientRef.current) {
            tokenClientRef.current.requestAccessToken();
        } else {
            console.error("Google clients are not initialized yet. Cannot sign in.");
            alert("Google Sign-In is not ready yet. Please wait a moment and try again.");
        }
    };
    
    const value = { isSignedIn, user, signIn, signOut };

    return <GoogleAuthContext.Provider value={value}>{children}</GoogleAuthContext.Provider>;
};
