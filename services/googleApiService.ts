// Helper function to create a base64url encoded email
const createMail = (to: string, from: string, subject: string, message: string) => {
    const emailLines = [
        `Content-Type: text/html; charset="UTF-8"`,
        `to: ${to}`,
        `from: ${from}`,
        `subject: ${subject}`,
        '',
        message,
    ];
    let email = emailLines.join('\r\n').trim();

    // Base64Url encode
    // A UTF-8 friendly solution is needed here for btoa
    const base64EncodedEmail = btoa(unescape(encodeURIComponent(email)));
    return base64EncodedEmail.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const sendEmail = async (to: string, from: string, subject: string, body: string): Promise<{ success: boolean; message?: string }> => {
    try {
        // Authentication check is now handled by the caller using GoogleAuthContext.
        // We assume gapi client has been initialized and the token has been set.
        if (!window.gapi || !window.gapi.client || !window.gapi.client.gmail) {
             throw new Error("Gmail API client is not available.");
        }
        
        const rawMessage = createMail(to, from, subject, body);

        await window.gapi.client.gmail.users.messages.send({
            userId: 'me',
            resource: {
                raw: rawMessage
            }
        });
        
        return { success: true, message: `Email sent to ${to}` };

    } catch (error: any) {
        console.error("Failed to send email via Gmail API:", error);
        // GAPI errors are often nested in the 'result' property
        const errorMessage = error.result?.error?.message || error.message || 'Failed to send email.';
        return { success: false, message: errorMessage };
    }
};
