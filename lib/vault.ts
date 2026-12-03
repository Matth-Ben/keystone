import crypto from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16

// La clé doit être en hexadécimal (64 caractères = 32 octets).
// Aucune clé de repli : un secret chiffré avec une clé connue n'est pas protégé.
const getMasterKey = () => {
    // Le contrôle porte sur les octets décodés : toute valeur qui fonctionnait
    // déjà (retour à la ligne, caractère en trop) donne la même clé qu'avant.
    const key = Buffer.from(process.env.VAULT_MASTER_KEY?.trim() ?? '', 'hex')
    if (key.length !== 32) {
        throw new Error('VAULT_MASTER_KEY doit être définie (64 caractères hexadécimaux)')
    }
    return key
}

// Format de stockage : IV:AuthTag:Contenu (hexadécimal).
// L'extension navigateur lit ce format : ne pas le changer sans la mettre à jour.
export function encrypt(text: string): string {
    const iv = crypto.randomBytes(IV_LENGTH)
    const cipher = crypto.createCipheriv(ALGORITHM, getMasterKey(), iv)

    let encrypted = cipher.update(text, 'utf8', 'hex')
    encrypted += cipher.final('hex')

    return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted}`
}

export function decrypt(encryptedText: string): string {
    const parts = encryptedText.split(':')
    if (parts.length !== 3) {
        throw new Error('Invalid encrypted text format')
    }

    const [ivHex, authTagHex, contentHex] = parts
    const decipher = crypto.createDecipheriv(ALGORITHM, getMasterKey(), Buffer.from(ivHex, 'hex'))
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'))

    let decrypted = decipher.update(contentHex, 'hex', 'utf8')
    decrypted += decipher.final('utf8')

    return decrypted
}
