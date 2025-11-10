/**
 * Hardcoded Catsone API Key.
 * NOTE: In a production environment, this should be handled more securely,
 * e.g., through environment variables on a backend server.
 */
const CATSONE_API_KEY = '2f8f1a6609ec157b7badf645d5fc9afb';

/**
 * Uploads transcription text to Catsone.com as an attachment for a candidate.
 *
 * @param candidateId - The ID of the candidate to associate the attachment with.
 * @param textContent - The transcription text.
 * @param contentType - The type of content being uploaded ('transcription' or 'summary').
 * @returns A promise that resolves on success or rejects on failure.
 */
export async function uploadToCatsone(candidateId: string, textContent: string, contentType: 'transcription' | 'summary'): Promise<{ success: boolean; message: string }> {
    // This is the actual Catsone API endpoint for uploading attachments to a candidate.
    const API_ENDPOINT = `https://api.catsone.com/v3/candidates/${candidateId}/attachments`;

    console.log(`Uploading to Catsone for candidate ${candidateId}`);
    console.log(`Using API endpoint: ${API_ENDPOINT}`);
    console.log(`Using API Key: ${CATSONE_API_KEY.substring(0, 4)}...`);

    const isSummary = contentType === 'summary';
    // Add date to filename to prevent overwrites and provide context
    const fileName = isSummary 
        ? `shrnuti-rozhovoru-${candidateId || 'id'}-${new Date().toISOString().split('T')[0]}.txt` 
        : `prepis-rozhovoru-${candidateId || 'id'}-${new Date().toISOString().split('T')[0]}.txt`;

    // Create a FormData object to send as a multipart/form-data request.
    const formData = new FormData();
    const textBlob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });

    // The Catsone API expects the file data under the 'file' key.
    formData.append('file', textBlob, fileName);
    
    try {
        const response = await fetch(API_ENDPOINT, {
            method: 'POST',
            headers: {
                // The API key is sent in the Authorization header using the "Token" scheme.
                'Authorization': `Token ${CATSONE_API_KEY}`,
                // 'Content-Type' is set automatically by the browser for FormData.
            },
            body: formData,
        });

        if (!response.ok) {
            // Try to parse the error response from Catsone for a more specific message.
            let errorMessage = `Chyba při nahrávání: Server odpověděl se statusem ${response.status}.`;
            try {
                const errorData = await response.json();
                // Catsone error responses often have a 'detail' field.
                errorMessage = errorData.detail || JSON.stringify(errorData);
            } catch (e) {
                // If the response is not JSON, use the status text.
                errorMessage = `${errorMessage} ${response.statusText}`;
            }
            throw new Error(errorMessage);
        }

        const successMessage = isSummary 
            ? 'Shrnutí bylo úspěšně nahráno jako příloha do Catsone.'
            : 'Přepis byl úspěšně nahrán jako příloha do Catsone.';
        
        return { success: true, message: successMessage };

    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Neznámá chyba při nahrávání do Catsone.';
        console.error('Chyba při nahrávání do Catsone:', error);
        // Reject the promise so the UI component can catch the error and display a message.
        return Promise.reject({ success: false, message: errorMessage });
    }
}
