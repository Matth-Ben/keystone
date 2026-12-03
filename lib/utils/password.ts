const CHARSET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+-=[]{}|;:,.<>?'

/**
 * Génère un mot de passe aléatoire avec le générateur cryptographique.
 */
export function generatePassword(length = 24): string {
    // On rejette les octets au-delà du dernier multiple pour éviter le biais du modulo
    const limit = 256 - (256 % CHARSET.length)
    const buffer = new Uint8Array(length)
    let password = ''

    while (password.length < length) {
        crypto.getRandomValues(buffer)
        for (const byte of buffer) {
            if (byte < limit && password.length < length) {
                password += CHARSET[byte % CHARSET.length]
            }
        }
    }

    return password
}
