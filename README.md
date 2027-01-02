Agora St-Jo

Plateforme de tutorat solidaire entre pairs et de certification d'engagement citoyen - Collège Lycée Saint-Joseph.

Présentation du projet

Agora St-Jo est une application web non lucrative conçue par des élèves pour structurer l'entraide scolaire au sein de l'établissement. Elle permet aux élèves rencontrant des difficultés ponctuelles d'être mis en relation avec des tuteurs volontaires sur des créneaux encadrés (CDI, Foyer, salles de permanence), tout en offrant aux tuteurs une reconnaissance officielle de leur engagement bénévole valorisable dans leur parcours supérieur (Parcoursup).

Fonctionnalités principales

• Mise en relation ciblée : Publication d'offres de disponibilités par matière, créneau horaire et lieu autorisé au sein de l'établissement.
• Notifications automatisées : Envoi instantané d'un récapitulatif de séance et d'un identifiant unique à 6 chiffres aux deux participants lors d'une réservation.
• Double validation anti-fraude : Comptabilisation d'une séance (2 heures maximum, sans chevauchement) uniquement après saisie croisée de l'identifiant de session par le tuteur et le tutoré.
• Certification PDF & vérification publique : Génération dynamique d'une attestation officielle comportant un numéro d'authenticité unique (AGORA-XXXXXXXX), vérifiable en direct sur la plateforme.
• Gestion : les référents suivent les séances de leur classe, l’administrateur gère l’ensemble
• Contact : retours (bug, suggestion, expérience) lus par l’administrateur
• Protection des données : Gestion sécurisée des données des mineurs, hébergement européen et espace dédié aux mentions légales et à la confidentialité.

Architecture technique

• Interface : HTML5, CSS3 (design éditorial minimaliste), JavaScript Vanilla
• Base de données & Authentification : Supabase (PostgreSQL, Row Level Security)
• Notifications transactionnelles : EmailJS
• Génération documentaire : PDF créé dans le navigateur (canvas, sans bibliothèque) et impression native
• Code : index.html, style.css, app.js (pages), certificat.js, contact.js
• Base : supabase/schema.sql (fichier unique) et supabase/functions/envoyer-mails
• Hébergement : Cloudflare Pages

Équipe fondatrice

• Adam A. - Fondateur · Conception, Architecture & Développement
• Reda B. - Cofondateur · Coordination Pédagogique & Vie Lycéenne
Projet éducatif développé au sein du Collège Lycée Saint-Joseph - Code et architecture publiés à des fins de transparence et de démonstration.
