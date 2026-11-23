# ADR-017 Conserver une phrase secrète Pulumi par projet et interdire le partage par StackReference

> Cet ADR décidait de garder une phrase secrète Pulumi par projet et de faire passer les secrets partagés par OpenBao
> plutôt que par `StackReference`. Il est déprécié : la flotte utilise désormais une seule phrase secrète.

> [!NOTE]\
> **Archivée le 2026-11-23.** La décision n'est plus en vigueur ; ce document n'est plus tenu à jour. Son statut
> d'origine était `proposed` : elle n'a jamais été mise en œuvre au-delà du principe.

## Ce que couvrait le document

L'ADR répondait à l'issue [#1171](https://github.com/chezmoidotsh/arcane/issues/1171) : une stack Pulumi qui lit par
`StackReference` une sortie secrète d'une autre stack, chiffrée avec une autre phrase secrète, l'obtient vide sans
erreur. Il retenait de garder une phrase secrète par projet, pour limiter l'impact d'une fuite à un seul projet, et de
cantonner `StackReference` aux stacks de bootstrap qui n'échangent que des valeurs non secrètes. Après le bootstrap,
toute donnée partagée entre projets devait passer par OpenBao. Il écartait une phrase secrète unique, une phrase secrète
stockée dans OpenBao, Pulumi ESC et un fournisseur de secrets KMS ou Vault transit.

## Pourquoi il est archivé

Une phrase secrète unique pour toute la flotte simplifie le quotidien et le passage à un opérateur Pulumi : un seul
`Secret` à fournir au lieu d'un par stack. L'isolation par projet que l'ADR cherchait à préserver apporte peu en
pratique : si la phrase secrète unique fuite, les secrets qu'elle protège, qui vivent au même endroit, auraient très
probablement fuité aussi. L'option 2 de l'ADR, rejetée à l'époque, est donc retenue de fait.

Le dépôt le montre : `fleet/.fnox.toml` déclare une seule `PULUMI_CONFIG_PASSPHRASE`, lue dans Bitwarden Secrets Manager
et partagée par les stacks de la flotte, et les stacks existantes ont été rechiffrées avec elle. Les lectures de secrets
entre stacks ne sont donc plus élidées. La règle « pas de `StackReference` après le bootstrap » et le regroupement des
stacks de bootstrap dans `chezmoi.sh` ne s'appliquent plus ; l'[ADR-021](../decisions/ADR-021-Passer-d-une-Vue-Projet-a-une-Vue-Flotte.md)
organise les projets Pulumi par élément de la flotte. Rien ne remplace l'ADR par une décision écrite : la phrase secrète
unique est un état de fait documenté dans `fleet/.fnox.toml`.

## Texte intégral

[`docs/decisions/ADR-017-Conserver-une-Phrase-Secrete-Pulumi-par-Projet-et-Interdire-le-Partage-par-StackReference.md`](https://github.com/chezmoidotsh/arcane/blob/022fde8c66f312220292338d98e830e6a6503fb9/docs/decisions/ADR-017-Conserver-une-Phrase-Secrete-Pulumi-par-Projet-et-Interdire-le-Partage-par-StackReference.md)
(commit `022fde8c`, 2026-10-24).

## Pour aller plus loin

- [ADR-021](../decisions/ADR-021-Passer-d-une-Vue-Projet-a-une-Vue-Flotte.md) : la flotte, avec un projet Pulumi par
  élément.
- [ADR-015](../decisions/ADR-015-Migrer-Crossplane-vers-Pulumi.md) : adoption de Pulumi et phase Operator différée.
- [ADR-001](../decisions/ADR-001-Gestion-Centralisee-des-Secrets.md) : OpenBao comme source des secrets.
