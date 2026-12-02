# 🪟 Smart Shutter Manager pour Home Assistant

Une intégration complète et prête à l'emploi pour gérer intelligemment vos volets roulants dans Home Assistant : verrouillage de sécurité, modes **Jour / Nuit / Manuel**, cran tactile **Persienne / Aération** et synchronisation automatique avec les commandes physiques murales (Somfy, RTS, IO, Zigbee, Z-Wave, etc.).

---

## ✨ Fonctionnalités principales

* **🔒 Verrouillage de sécurité (`switch.<volet>_verrouillage`)** : bloque instantanément tout ordre d'ouverture ou de fermeture (automatisations, interface ou assistant vocal) lorsque le cadenas est activé.
* **🧭 Gestion intelligente des modes (`select.<volet>_mode`)** : bascule automatiquement entre **Jour**, **Nuit** et **Manuel** selon l'action effectuée (interface, automatisation ou interrupteur mural physique).
* **🌤️ Cran Persienne / Aération configurable** : lors d'un glissement manuel entre `1 %` et le seuil configuré (par défaut `15 %`), le volet s'arrête automatiquement en position persienne ajourée. Un glissement tout en bas (`0 %`) ou une automatisation ferme le volet complètement.
* **⚡ Synchronisation des boutons physiques** : détecte les mouvements déclenchés depuis les télécommandes ou interrupteurs muraux pour maintenir l'état et la position cible parfaitement à jour.
* **🛑 Action intelligente `stop_or_lock`** : arrête immédiatement le volet s'il est en mouvement, ou verrouille/déverrouille le cadenas s'il est à l'arrêt.

---

## 📦 Installation via HACS

1. Ouvrez **HACS** dans votre instance Home Assistant.
2. Cliquez sur les **trois points en haut à droite** (`⋮`) > **Dépôts personnalisés**.
3. Collez l'URL de ce dépôt : `https://github.com/cynik37/smart-shutter-manager`
4. Sélectionnez la catégorie **Intégration** et cliquez sur **Ajouter**.
5. Recherchez **Smart Shutter Manager** dans HACS, cliquez sur **Télécharger**, puis **redémarrez Home Assistant**.

---

## ⚙️ Configuration

1. Allez dans **Paramètres** > **Appareils et services**.
2. Cliquez sur **+ Ajouter une intégration** en bas à droite.
3. Recherchez **Smart Shutter Manager**.
4. Sélectionnez :
   * **Volet** : votre entité `cover.*` existante.
   * **Temps de course complet** : la durée en secondes pour une ouverture/fermeture complète (ex. `18 s`).
   * **Position Persienne / Aération** : le seuil d'arrêt ajouré (par défaut `15 %`).
5. Répétez l'opération pour chacun de vos volets.

---

## 🛠️ Services disponibles

### `smart_shutter_manager.apply_mode`
Applique un mode (`Jour` ou `Nuit`) à un ou plusieurs volets **uniquement s'ils ne sont pas verrouillés ni en mode `Manuel`**. Idéal pour vos automatisations au lever et au coucher du soleil :

```yaml
action: smart_shutter_manager.apply_mode
data:
  entity_id:
    - cover.volet_salon
    - cover.volet_cuisine
  mode: Jour
```

### `smart_shutter_manager.stop_or_lock`
Arrête le volet s'il est en cours de mouvement, ou active/désactive son verrouillage s'il est à l'arrêt :

```yaml
action: smart_shutter_manager.stop_or_lock
data:
  entity_id: cover.volet_salon
```
