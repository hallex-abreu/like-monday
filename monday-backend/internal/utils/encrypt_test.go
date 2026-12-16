package utils

import "testing"

func TestEncryptDecryptRoundTrip(t *testing.T) {
	t.Setenv("ENCRYPTION_KEY", "")
	t.Setenv("JWT_SECRET", "test-secret-with-at-least-32-characters-xx")

	plain := "sk-ant-super-secret-api-key-123456"

	cipher, err := Encrypt(plain)
	if err != nil {
		t.Fatalf("Encrypt: %v", err)
	}
	if cipher == "" || cipher == plain {
		t.Fatalf("ciphertext não deve ser vazio nem igual ao texto puro; got %q", cipher)
	}

	got, err := Decrypt(cipher)
	if err != nil {
		t.Fatalf("Decrypt: %v", err)
	}
	if got != plain {
		t.Fatalf("round-trip falhou: got %q, want %q", got, plain)
	}
}

func TestEncryptNonceIsRandom(t *testing.T) {
	t.Setenv("ENCRYPTION_KEY", "")
	t.Setenv("JWT_SECRET", "test-secret-with-at-least-32-characters-xx")

	a, _ := Encrypt("same-input")
	b, _ := Encrypt("same-input")
	if a == b {
		t.Fatal("duas cifragens do mesmo texto não deveriam coincidir (nonce aleatório)")
	}
}

func TestEmptyStringPassesThrough(t *testing.T) {
	if c, _ := Encrypt(""); c != "" {
		t.Fatalf("Encrypt(\"\") deveria ser vazio; got %q", c)
	}
	if p, _ := Decrypt(""); p != "" {
		t.Fatalf("Decrypt(\"\") deveria ser vazio; got %q", p)
	}
}

func TestDecryptWrongKeyFails(t *testing.T) {
	t.Setenv("ENCRYPTION_KEY", "")
	t.Setenv("JWT_SECRET", "original-secret-with-32plus-characters-aa")
	cipher, _ := Encrypt("secret")

	// Simula troca de chave: a mesma cifra não deve decifrar.
	t.Setenv("JWT_SECRET", "different-secret-with-32plus-chars-bbbbbb")
	if _, err := Decrypt(cipher); err == nil {
		t.Fatal("Decrypt com chave diferente deveria falhar")
	}
}
