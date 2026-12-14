# Privacy boundaries

| Location | What may be available |
| --- | --- |
| Author browser | Plaintext while editing, browser-local writing, downloaded files and remembered unlock material on trusted devices |
| Service | Account and recipient details, credential identifiers, public keys, wrapped keys, ciphertext, timing and mail status |
| Identity and mail providers | Login or message metadata, recipient addresses and notification links as applicable |
| Recipient | The released writing after decryption, including any copies they make |

For the current private flow, the service database and its ordinary server encryption key alone are insufficient to open the author vault. The browser must trust the application code it receives. A compromised device, malicious script update or compromised deployment can expose plaintext. Legacy server-managed routes have different properties. Disable legacy writes on hosted instances.

Use a private window on shared devices and close it afterwards. Disconnecting a device does not erase existing local copies. Plain file exports may contain readable writing. Keep recovery material separate and secure. Lost credentials without an alternative unlock method can mean permanent loss.

This is an engineering overview. Each operator must document their own processing, retention and recovery practices.
