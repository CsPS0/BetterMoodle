package io.github.csps0.bettermoodle.data

import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.content.edit
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Encrypts short texts. Null when the phone cannot do it, or can no longer read what it wrote. */
interface Vault {
    fun seal(text: String): String?
    fun open(sealed: String): String?
}

/** The key lives in the phone's key store: it cannot be copied off the phone, not even with a backup. */
object PhoneVault : Vault {
    private const val STORE = "AndroidKeyStore"
    private const val ALIAS = "saved-login"
    private const val CIPHER = "AES/GCM/NoPadding"
    private const val IV_BYTES = 12

    private fun key(): SecretKey {
        val store = KeyStore.getInstance(STORE).apply { load(null) }
        (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE).apply {
            init(
                KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build(),
            )
        }.generateKey()
    }

    override fun seal(text: String): String? = guarded {
        val cipher = Cipher.getInstance(CIPHER).apply { init(Cipher.ENCRYPT_MODE, key()) }
        Base64.encodeToString(cipher.iv + cipher.doFinal(text.toByteArray()), Base64.NO_WRAP)
    }

    override fun open(sealed: String): String? = guarded {
        val bytes = Base64.decode(sealed, Base64.NO_WRAP)
        val cipher = Cipher.getInstance(CIPHER).apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, IV_BYTES)) }
        cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES).decodeToString()
    }

    private fun guarded(block: () -> String): String? = try {
        block()
    } catch (e: GeneralSecurityException) {
        null
    } catch (e: java.security.ProviderException) {
        null // some phones fail this way when their key store is damaged
    } catch (e: IllegalArgumentException) {
        null
    }
}

/** What the user typed to sign in, so they do not have to type it again. */
class SavedLogin(private val prefs: SharedPreferences, private val vault: Vault) {
    val username: String? get() = prefs.getString("username", null)

    /** The password, if the user let the app keep it. */
    fun password(): String? = prefs.getString("password", null)?.let(vault::open)

    fun save(username: String, password: String?) {
        val sealed = password?.let(vault::seal)
        prefs.edit { putString("username", username); putString("password", sealed) }
    }

    fun forgetPassword() = prefs.edit { remove("password") }

    /** After a browser sign-in no typed name belongs to the account. */
    fun clear() = prefs.edit { remove("username"); remove("password") }
}
