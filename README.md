# 🪟 Smart Shutter Card

Une carte Lovelace moderne, fluide et 100 % autonome pour piloter vos volets roulants dans **Home Assistant** — sans aucune intégration ou dépendance externe à configurer.

![Aperçu animé de Smart Shutter Card](https://github.com/cynik37/smart-shutter-manager/blob/main/demo-smart-shutter-manager.gif)
![screen Smart Shutter Card](https://github.com/cynik37/smart-shutter-manager/blob/main/screen-smart-shutter-manager.png)
---

## ✨ Fonctionnalités

* **Zéro configuration serveur** : s'installe directement comme une carte Lovelace via HACS et s'ajoute depuis l'éditeur visuel de votre tableau de bord.
* **Animation proportionnelle en temps réel** : le tablier descend et remonte selon la durée réelle de course configurée pour chaque volet (`travel_time`), avec gestion de la latence moteur.
* **Cran Persienne / Aération intelligent** :
  * Repère visuel discret en pointillés sur la fenêtre.
  * Glissez n'importe sous le repère pour forcer automatiquement la position **Persienne** (lames ajourées en bas de fenêtre).
  * Glissez jusqu'au tout en bas ou cliquez sur l'icône du volet pour une fermeture complète (lames serrées).
* **Arrêt d'urgence & Verrouillage (Cadenas)** :
  * Pendant un mouvement, le bouton d'action devient un bouton **Stop** rouge qui fige instantanément le volet sur place.
  * À l'arrêt, le **cadenas** verrouille le volet contre toute manipulation accidentelle sur la carte et interdit l'ouverture du volet par une automatisation.
* **Suivi des modes & automatisations** :
  * Affiche en bas à gauche le mode actif (**Jour**, **Nuit** ou **Manuel**).
  * Affiche en bas à droite l'heure et le sens (`↑` / `↓`) de la prochaine ouverture ou fermeture automatique prévue.
* **Adaptation native au thème Home Assistant** : épouse automatiquement les couleurs, bordures et transparences de votre thème clair ou sombre, avec un format natif **6 colonnes × 3 lignes**.

---

## 📦 Installation via HACS

1. Ouvrez **HACS** dans Home Assistant.
2. Cliquez sur les **trois points (`⋮`)** en haut à droite > **Dépôts personnalisés**.
3. Ajoutez l'URL du dépôt :
   ```text
   https://github.com/cynik37/smart-shutter-manager
   ```
4. Sélectionnez la catégorie **Interface utilisateur** (*Dashboard / Lovelace*) et cliquez sur **Ajouter**.
5. Recherchez **Smart Shutter Card** dans HACS et cliquez sur **Télécharger**.
6. Rechargez votre navigateur (`Ctrl + F5`).

---

## ⚙️ Configuration

La carte dispose d'un **éditeur visuel complet** : cliquez sur **+ Ajouter une carte** dans votre tableau de bord et choisissez **Smart Shutter Card**.

### Exemple en YAML

```yaml
type: custom:smart-shutter-card
entity: cover.volet_salon
name: Salon
icon: mdi:sofa
persienne_position: 15
travel_time: 18
```

### Options disponibles

| Option | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| `entity` | `string` | *(Requis)* | Identifiant de l'entité volet (`cover.*`). |
| `name` | `string` | Nom de l'entité | Nom affiché en haut de la carte. |
| `icon` | `string` | `mdi:window-shutter` | Icône affichée en haut à gauche (clic = fermeture complète). |
| `persienne_position` | `number` | `15` | Pourcentage d'ouverture (`1` à `xx %`) correspondant au cran Persienne. |
| `travel_time` | `number` | `18` | Temps complet en secondes (`5` à `120 s`) que le volet met pour ce fermer IRL. |

---

## 👤 Auteur

Développé par **[@cynik37](https://github.com)**.
