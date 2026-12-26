# CLAUDE.md

Guide pour travailler sur **Ahoy!** — bataille navale au thème pirate.

## Le projet

SPA **Vue 3.5 + Vite 8**, sans framework UI, déployée sur Netlify (`netlify.toml` : publish `dist`, redirect SPA `/* → /index.html`).

Le jeu est **desktop uniquement** : `src/App.vue` affiche une modale bloquante à 1100px de large ou moins. Ne pas supposer qu'il est responsive.

## Commandes

```bash
npm run dev         # dev server Vite
npm run build       # build prod → dist/
npm run preview     # sert le build
npm test            # vitest run
npm run test:watch  # vitest en watch
npm run typecheck   # vue-tsc --noEmit
npm run lint        # eslint --fix + prettier --write
npm run lint:check  # signale sans corriger
```

**Lint** : `npm run lint` corrige (`eslint --fix` puis `prettier --write`), `npm run lint:check` se contente de signaler — c'est la variante pour vérifier sans toucher aux fichiers. **Le compte attendu est zéro** : plus de warnings de référence, le repo est propre. Si `lint:check` sort quelque chose, c'est à toi.

- Tests : **Vitest** (configuré dans `vite.config.js`, specs dans `tests/**/*.spec.js`). Environnement `jsdom`. Les classes de `src/classes/` sont du TypeScript sans dépendance Vue, ce sont les seams naturels ; les composants demandent `@vue/test-utils` et le valent rarement ici.
- **Typecheck** : `npm run typecheck` (`vue-tsc --noEmit`). Il est aussi la première moitié de `npm run build` — **le build échoue sur une erreur de type**, il ne la contourne pas.
- **Pas d'`any`**, ni explicite ni implicite : `strict`, `noImplicitAny`, `noUnusedLocals` et `noUnusedParameters` sont tous actifs, `allowJs` est désactivé. Tout `src/` est en TypeScript. Si un type manque à une frontière (DOM, JSON, API préfixée vendeur), écrire l'interface ou une fonction de garde — `Game.readSave()` et `src/utils/fullscreen.ts` sont les deux modèles.
- `typescript` est épinglé en `~6.0.0` : la 7.0 n'expose plus l'API JS dont `vue-tsc` dépend. Ne pas passer en `latest`.
- **Node 24** (`.nvmrc`, `netlify.toml`). Le socle l'exige : `vue-i18n` 11 demande Node >= 22, Node 20 est EOL et Node 22 en maintenance.
- **Pas de `.npmrc`** : `npm install` réussit sans `legacy-peer-deps`. S'il se met à échouer, l'arbre de dépendances est faux — le corriger, pas remettre le drapeau.

## Architecture

- La logique de jeu est en **classes TypeScript pures** dans `src/classes/`, en dehors de tout ce qui touche à Vue. **Aucune ne porte de membre `private` ou `protected`** : l'instance unique vit derrière `reactive()`, qui rend une vue structurelle, et un type structurel ne peut jamais satisfaire une classe à membres non publics — repasser un bateau lu depuis la racine à `Map.removeBoat()` cesserait de compiler. Le préfixe `_` marque ce qui est interne.
- Les composants lisent la racine par `currentPlayer()` / `currentEnemy()` (`src/game.ts`), dans un `computed`. Ces deux accesseurs transforment la garantie du routeur (`meta.requiresGame`) en type, une fois, au lieu d'une assertion non-nulle à chacune des quarante lectures. Le vocabulaire du domaine est dans `src/classes/types.ts` : `Cell`, `Mood`, `AttackResult`, `EnemyClassName`, et `MessageKey`, dérivé de `fr.json` — une clé morte ou mal orthographiée tombe au typecheck.
- L'instance unique est `game`, exportée par `src/game.ts` : `reactive(new Game())`. Composants et routeur importent ce même objet (`import { game } from "@/game"`). Une seule racine réactive, pas de `toRaw`, aucune référence à l'objet brut : `Fleet.selectBoat()` compare les bateaux par référence, et un bateau brut n'est jamais égal à son proxy.
- **Pas de store.** Tout l'état du jeu passe par `game`.
- Persistance : `localStorage.ahoyGame` contient trois champs en JSON, `name`, `identity` et `level` (`SavedGame` dans `src/classes/Game.ts`). `newGame()` et `nextLevel()` l'écrivent par `_save()`. `Game.readSave()` le relit et rend `null` si la sauvegarde est absente, illisible ou d'un ancien format ; `loadGame()` reçoit le résultat. La lecture est protégée par un `try/catch`, l'écriture ne l'est pas (mode privé Safari, quota dépassé).
- Router (`src/router/index.ts`) : 4 routes, `/`, `/placement`, `/pre-fight` et `/fight`. Deux `beforeEach` :
  1. pose/retire une classe sur `<body>` depuis `meta.bodyClass` (le CSS des vues cible `body.home`, `body.fight`…) ;
  2. redirige vers Home si la route porte `meta.requiresGame` et que `game.player` est `null`. Toutes les routes sauf `/` le portent.

### Hiérarchie des classes

```
Character (map, fleet, health=20, mood, attack())
├── Player   (identity, phrase via PlayerProfileHelper)
└── Enemy    (IA de ciblage : _strategy / _postAttack, powers)
    └── SimpleSam, ChisanaKaizoku, JackTheBurned, MamanBrigitte, Z
```

Supports : `Map` (trois grilles 10×10 — `boatMap`, `hitMap`, `hoverMap`), `Fleet` → `Boat`, `Power`, et les helpers de `src/classes/helpers/`.

L'IA par défaut d'`Enemy` cherche en croix autour du premier touché (`firstHit`, `direction`, `hitStrike`). Un ennemi la spécialise en surchargeant `_strategy()` — ex. `SimpleSam` retourne `_randomHit()`, donc tir purement aléatoire.

## Ajouter un ennemi

Modèle de référence : `src/classes/enemies/SimpleSam/`.

1. `src/classes/enemies/<Nom>/<Nom>.ts` : classe étendant `Enemy`, avec `name` / `phrase` / `nature` contenant des **clés i18n** (pas du texte), un `className` littéral, et ses `Power` construits dans le constructeur.
2. `src/classes/enemies/<Nom>/<Nom>Fleet.ts` (optionnel) : étendre `Fleet` et surcharger `_populateFleet()` pour une composition différente.
3. Ajouter les clés dans `src/locales/fr.json` **et** `en.json` (préfixe court, ex. `ss_*` pour Simple Sam).
4. Instancier dans `enemyList` de `src/classes/Game.ts` : **l'ordre du tableau = l'ordre des niveaux**.
5. Images en `.webp` : `public/players/<ClassName>/` (`default`, `joy`, `despair`, `mocking`, `wanted`) et `public/boats/<ClassName>/` (`ok`, `hit`, `destroyed`). Si le décor change, ajouter `public/fight/<ClassName>/` et la règle `body.fight.<ClassName>` dans `src/views/Fight.vue`.
6. Ajouter le `className` aux tableaux `enemyClasses` de `src/main.ts` **et** `src/router/index.ts` (nettoyage des classes body).
7. Ajouter le `className` à l'union `EnemyClassName` (`src/classes/types.ts`) et à `GameEnemy` (`src/classes/Game.ts`), puis **deux** `case` : un dans `_enemyTurn()` pour le tour de l'ennemi, un dans `_playerAttackReaction()` pour sa réaction au tir du joueur. Les deux `switch` sont exhaustifs : sans son `case`, **le typecheck échoue**. Un ennemi sans tour spécial met son `case` avec les autres sur `_defaultEnemyTurn()`, et un ennemi sans réaction le met sur `_endPlayerRound()`.

## Conventions

- **i18n** : clés en snake_case français (`nouvelle_partie`, `ss_main_power_name`). Les classes stockent la clé, le template fait `$t(...)`. Jamais de texte en dur dans `src/classes/`. Locale : le choix enregistré dans `localStorage.ahoyLocale`, sinon celle du navigateur, sinon `en` (`src/plugins/i18n.ts`).
- **Styles** : LESS dans les SFC (`<style scoped lang="less">`, ou non-scoped pour cibler `body.<page>`). Pas de Sass.
- **Positionnement** : design de référence **1920×1080**, converti à l'exécution par le composable `src/composables/useResponsivePosition.ts`. Ne pas réintroduire jQuery : il a été retiré des dépendances.
- **Assets** : servis depuis `public/`, référencés en **chemin absolu** (`/home/bg.webp`) — pas d'import géré par le bundler ; le préfixe passe par `assetUrl()` (`src/utils/assets.ts`). Images en `.webp` (migration faite). Audio via le singleton `src/utils/AudioManager.ts` : toujours passer par lui, ne jamais instancier `new Audio()`.
- Tout listener `window` ou `document` ajouté par un composant doit être retiré dans `onBeforeUnmount()` ou `onUnmounted()` : des fuites mémoire ont déjà été corrigées sur 6 composants.

## Pièges

- `Game._enemyTurn()` dispatche sur `this.enemyList[this.level].className`, **pas** sur `constructor.name` : ce dernier est mangé par la minification en production. Ne jamais « simplifier » vers `constructor.name`.
- Les deux moitiés du round vivent dans `Game` : `playerAttack()` résout le tir du joueur et la réaction de l'ennemi, `_enemyTurn()` le tour de l'ennemi. Les composants de combat n'ont plus de logique de round — `EnemyMap.vue` appelle `game.playerAttack(x, y)` et affiche le résultat.
- Les tours sont une cascade de `setTimeout` imbriqués : toute modification du timing doit être vérifiée en jeu.
- `animate.css` est importé pour son CSS seul dans `src/main.ts` : les transitions de combat utilisent ses classes `animate__*`. Ne pas le passer à `app.use()` : il n'expose pas d'`install`.

## Workflow et skills

Le repo ne suit que deux skills, propres à Ahoy : `.claude/skills/code-review/SKILL.md` et `.claude/skills/deliver/SKILL.md`. Le `.gitignore` ignore le reste de `.claude/`. `/simplify` est fourni par Claude Code. Les autres skills cités ici sont installés dans `~/.claude/skills/`, communs à tous les repos perso. Le point d'entrée est **`/ask-matt`** : il route vers le bon skill selon la situation et documente le flux complet.

Flux principal : `/grilling` (affûter l'idée) → `/to-tickets` (découper en issues GitHub) → `/deliver` par issue (qui pilote `/tdd`, `/code-review`, `/simplify`, puis `/commit`). Rampes d'accès : `/diagnosing-bugs` quand quelque chose casse, `/wayfinder` pour un chantier trop gros pour une seule session.

- Tracker : GitHub Issues sur `florianleux/Ahoy`, via `gh`.
- `/deliver` travaille dans un worktree `../Ahoy-<numéro-issue>` et merge en `--ff-only` sur `main`.
- Ce repo n'a **pas de `specs/`** : la référence domaine, c'est ce fichier. Créer `specs/` seulement si un chantier multi-sessions en a vraiment besoin.
