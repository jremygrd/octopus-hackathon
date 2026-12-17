## Jouer à Surge

- **Salon** · Choisis une compagnie ou le tirage au sort, puis crée un salon. Invite les autres joueurs par lien ou par code avant le lancement. Les places libres deviennent des pilotes IA. Une personne peut aussi contrôler les trois factions dans trois nouveaux onglets indépendants. Dupliquer un onglet peut copier sa session.

Au départ, tu as 320 de métal, un QG, trois ouvriers et un éclaireur. Deux ouvriers récoltent déjà. Le troisième est sélectionné. Choisis **Usine**, puis clique sur le sable à un endroit où l’aperçu est vert. L’ouvrier doit atteindre le chantier et y travailler. Pour reprendre un chantier interrompu, sélectionne un ouvrier et fais un clic droit sur le chantier.

Une fois l’usine prête, sélectionne-la et clique sur **Éclaireur**. Pour produire des blindés, fais d’abord construire une centrale, une raffinerie ou une éolienne. Un clic droit au sol avec l’usine ou le QG sélectionné définit le point de ralliement des prochaines unités.

### Commandes

| Geste | Effet |
| --- | --- |
| Clic gauche | Sélectionner une unité ou un bâtiment allié |
| Glisser avec le bouton gauche | Sélectionner les unités dans le rectangle |
| Maj + clic ou rectangle | Modifier la sélection |
| Double clic sur une unité | Sélectionner toutes tes unités du même type |
| Clic droit sur le sable | Se déplacer en formation, en ignorant les combats pendant le trajet |
| Clic droit sur un ennemi | Poursuivre et attaquer l’unité ou le bâtiment ciblé |
| Clic droit sur un filon | Envoyer les ouvriers sélectionnés récolter |
| A puis clic gauche | Avancer et engager les ennemis à portée |
| S | Interrompre les ordres des unités sélectionnées |
| F2 | Sélectionner les éclaireurs et blindés |
| 1 à 6 | Activer le bouton correspondant dans la barre de commandes |
| Échap | Annuler le placement ou l’assaut, puis désélectionner |
| Molette | Zoomer sur le curseur |
| Glisser avec le bouton droit ou central, ou flèches | Déplacer la caméra une fois le plateau agrandi |
| Clic gauche ou glisser sur la mini-carte | Déplacer la caméra vers une zone |
| Clic droit sur la mini-carte | Envoyer la sélection sur place ou fixer le ralliement |
| Espace ou bouton QG | Revenir à la vue de départ sur le QG |

Le bouton haut-parleur à côté du chronomètre active les sons de tir, d’explosion, d’extraction et de livraison. Ils sont désactivés à l’ouverture du jeu. Le faisceau doré indique l’extraction. Le cristal au-dessus d’un drone représente sa cargaison. Le gain s’affiche à la livraison au QG.

Un nouvel ordre remplace le précédent immédiatement. Les véhicules à l’arrêt tirent automatiquement à portée. Le centre du plateau est un terrain ordinaire. Chaque perte de QG élimine la compagnie et ses forces. En cas de destruction simultanée de tous les QG restants, la partie se termine à égalité.

Recharger le même onglet conserve le joueur. Quitter explicitement la partie passe la main à une IA. Fermer l’onglet sans quitter laisse les unités en place. Les salons abandonnés sans départ explicite ne sont pas purgés automatiquement.

## Économie et production

Les six filons sont accessibles à tous. Chacun des trois petits filons de départ contient 1 800 de métal. Les trois grands contiennent 6 000 chacun. Un ouvrier extrait jusqu’à 20 de métal en deux secondes et le rapporte au QG. Pour récolter ailleurs, donne-lui un nouvel ordre sur un filon.

| Production | Coût | Durée | Fonction |
| --- | --- | --- | --- |
| Ouvrier au QG | 45 métal | 4 s | Récolte et construction |
| Usine | 140 métal | 8 s | Production de véhicules |
| Installation de faction | 80 métal | 5 s | +6 de la ressource de faction par seconde |
| Défense | 100 métal + 30 de faction | 6 s | Tir automatique et protection de proximité |
| Éclaireur à l’usine | 55 métal | 4 s | Reconnaissance et raid |
| Blindé à l’usine | 90 métal + 35 de faction | 7 s | Assaut lourd |

Chaque compagnie peut déployer 32 unités et 16 bâtiments, QG compris. Les unités en file comptent pour la limite. Un bâtiment peut avoir cinq commandes en attente, production en cours comprise.

| Compagnie | Installation et ressource | Ouvrier | Défense | Blindé |
| --- | --- | --- | --- | --- |
| EDF | Centrale à uranium | Sonde de réparation | Dôme protecteur | Bastion résistant |
| Total | Raffinerie de pétrole | Piqûre armée | Brasier offensif | Bélier puissant |
| Octopus | Éolienne à vent | Planeur rapide | Balise défensive | Mistral d’interception |

## Terrain

Chaque partie tire une graine. La carte s’étend sur environ 500 × 512 mètres. Les QG sont espacés de 120° et distants d’environ 305 mètres. Le premier filon reste à 27 mètres de la base.

La caméra démarre près du QG. Le terrain hors de portée reste dans l’ombre, y compris au zoom minimal. Un éclaireur voit à 60 mètres, un QG à 65 mètres et un ouvrier à 34 mètres. La mini-carte montre le relief et les contacts visibles. Un ennemi qui quitte la zone de vision disparaît à nouveau. Une unité qui le poursuivait rejoint sa dernière position connue. Les points d’interrogation en haut indiquent les QG hors de vue.

Les reliefs sont symétriques et les bâtiments peuvent modifier les passages en cours de partie. Le serveur tente le déplacement direct, puis calcule un détour par A* si un obstacle bloque la trajectoire. Les ordres visent des coordonnées libres à l’intérieur du plateau. Les modèles Three.js utilisent une caméra orthographique et les axes X et Z pour le sol.
