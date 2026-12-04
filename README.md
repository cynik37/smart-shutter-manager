# 🪟 Smart Shutter Card

A modern, smooth, and 100% standalone Lovelace card to control your roller shutters in **Home Assistant** — with zero backend integration or external dependencies required.

🌍 **Supported UI languages:** <p align="center">
  <a href="#en"><img src="https://flagcdn.com/w20/gb.png" alt="English"> English</a> •
  <a href="#fr"><img src="https://flagcdn.com/w20/fr.png" alt="Français"> Français</a> •
  <a href="#de"><img src="https://flagcdn.com/w20/de.png" alt="Deutsch"> Deutsch</a> •
  <a href="#nl"><img src="https://flagcdn.com/w20/nl.png" alt="Nederlands"> Nederlands</a> •
  <a href="#es"><img src="https://flagcdn.com/w20/es.png" alt="Español"> Español</a> •
  <a href="#it"><img src="https://flagcdn.com/w20/it.png" alt="Italiano"> Italiano</a>
</p>

![Aperçu animé de Smart Shutter Card](https://github.com/cynik37/smart-shutter-manager/blob/main/demo-smart-shutter-manager.gif)
![screen Smart Shutter Card](https://github.com/cynik37/smart-shutter-manager/blob/main/screen-smart-shutter-manager.png)

---

## ✨ Features

* **Zero Server Configuration**: Installs directly as a Lovelace card via HACS and can be added immediately from your dashboard's visual editor.
* **Real-Time Proportional Animation**: The shutter curtain moves smoothly according to the actual full-travel duration configured for each shutter (`travel_time`), including motor start latency compensation.
* **Smart Tilt / Ventilation Preset (*Persienne*)**:
  * Subtle dashed visual marker inside the window frame.
  * Drag anywhere below the marker to automatically snap to the **Tilt / Persienne** position (slats spaced open at the bottom of the window).
  * Drag all the way to the bottom or tap the top-left shutter icon for a full blackout close (tight slats).
* **Emergency Stop & Lock (Padlock)**:
  * While moving, the top-right action button turns into a red **Stop** button that immediately freezes the shutter in place.
  * When idle, the **padlock** locks the card to prevent accidental touches and blocks automated openings.
* **Mode & Next Automation Display**:
  * Displays the active mode in the bottom-left corner (**Day**, **Night**, or **Manual**).
  * Displays the time and direction (`↑` / `↓`) of the next scheduled automatic opening or closing in the bottom-right corner.
* **Native Home Assistant Theme & Multi-Language Support**: Automatically adapts to your theme's colors, borders, and transparency, translates into 6 languages (`en`, `fr`, `de`, `nl`, `es`, `it`), and uses a native **6 columns × 3 rows** grid layout.

---

## 📦 Installation via HACS

1. Open **HACS** in Home Assistant.
2. Click the **three dots (`⋮`)** in the top-right corner > **Custom repositories**.
3. Add the repository URL:
   ```text
   https://github.com/cynik37/smart-shutter-manager
   ```
4. Select the **Dashboard** (*Lovelace*) category and click **Add**.
5. Search for **Smart Shutter Card** in HACS and click **Download**.
6. Hard-refresh your browser (`Ctrl + F5`).

---

## ⚙️ Configuration

The card includes a **full visual UI editor**: click **+ Add Card** on your dashboard and select **Smart Shutter Card**.

### YAML Example

```yaml
type: custom:smart-shutter-card
entity: cover.volet_salon
name: Living Room
icon: mdi:sofa
persienne_position: 15
travel_time: 18
```

### Available Options

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `entity` | `string` | *(Required)* | Entity ID of the roller shutter (`cover.*`). |
| `name` | `string` | Entity friendly name | Display name shown at the top of the card. |
| `icon` | `string` | `mdi:window-shutter` | Top-left icon (tapping it triggers a full close). |
| `persienne_position` | `number` | `15` | Opening percentage (`1` to `xx%`) corresponding to the tilt/ventilation preset. |
| `travel_time` | `number` | `18` | Full travel duration in seconds (`5` to `120s`) that the shutter takes to close in real life. |

---

<details>
<summary>🇫🇷 <b>Version Française (Cliquez pour dérouler)</b></summary>

<br>

Une carte Lovelace moderne, fluide et 100 % autonome pour piloter vos volets roulants dans **Home Assistant** — sans aucune intégration ou dépendance externe à configurer.

### ✨ Fonctionnalités

* **Zéro configuration serveur** : s'installe directement comme une carte Lovelace via HACS et s'ajoute depuis l'éditeur visuel de votre tableau de bord.
* **Animation proportionnelle en temps réel** : le tablier descend et remonte selon la durée réelle de course configurée pour chaque volet (`travel_time`), avec gestion de la latence moteur.
* **Cran Persienne / Aération intelligent** :
  * Repère visuel discret en pointillés sur la fenêtre.
  * Glissez n'importe où sous le repère pour forcer automatiquement la position **Persienne** (lames ajourées en bas de fenêtre).
  * Glissez jusqu'au tout en bas ou cliquez sur l'icône du volet pour une fermeture complète (lames serrées).
* **Arrêt d'urgence & Verrouillage (Cadenas)** :
  * Pendant un mouvement, le bouton d'action devient un bouton **Stop** rouge qui fige instantanément le volet sur place.
  * À l'arrêt, le **cadenas** verrouille le volet contre toute manipulation accidentelle sur la carte et interdit l'ouverture du volet par une automatisation.
* **Suivi des modes & automatisations** :
  * Affiche en bas à gauche le mode actif (**Jour**, **Nuit** ou **Manuel**).
  * Affiche en bas à droite l'heure et le sens (`↑` / `↓`) de la prochaine ouverture ou fermeture automatique prévue.
* **Adaptation native au thème Home Assistant & Multilingue** : épouse automatiquement les couleurs, bordures et transparences de votre thème clair ou sombre, traduit automatiquement en 6 langues (`en`, `fr`, `de`, `nl`, `es`, `it`), avec un format natif **6 colonnes × 3 lignes**.

### 📦 Installation via HACS

1. Ouvrez **HACS** dans Home Assistant.
2. Cliquez sur les **trois points (`⋮`)** en haut à droite > **Dépôts personnalisés**.
3. Ajoutez l'URL du dépôt :
   ```text
   https://github.com/cynik37/smart-shutter-manager
   ```
4. Sélectionnez la catégorie **Interface utilisateur** (*Dashboard / Lovelace*) et cliquez sur **Ajouter**.
5. Recherchez **Smart Shutter Card** dans HACS et cliquez sur **Télécharger**.
6. Rechargez votre navigateur (`Ctrl + F5`).

### ⚙️ Configuration

La carte dispose d'un **éditeur visuel complet** : cliquez sur **+ Ajouter une carte** dans votre tableau de bord et choisissez **Smart Shutter Card**.

#### Exemple en YAML

```yaml
type: custom:smart-shutter-card
entity: cover.volet_salon
name: Salon
icon: mdi:sofa
persienne_position: 15
travel_time: 18
```

#### Options disponibles

| Option | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| `entity` | `string` | *(Requis)* | Identifiant de l'entité volet (`cover.*`). |
| `name` | `string` | Nom de l'entité | Nom affiché en haut de la carte. |
| `icon` | `string` | `mdi:window-shutter` | Icône affichée en haut à gauche (clic = fermeture complète). |
| `persienne_position` | `number` | `15` | Pourcentage d'ouverture (`1` à `xx %`) correspondant au cran Persienne. |
| `travel_time` | `number` | `18` | Temps complet en secondes (`5` à `120 s`) que le volet met pour se fermer IRL. |

</details>

---

## 👤 Author / Auteur

Created by **[@cynik37](https://github.com/cynik37)**.
