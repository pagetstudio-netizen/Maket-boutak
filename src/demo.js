// ⚠️ DONNÉES DE DÉMONSTRATION (fictives). Remplacer par Supabase plus tard.
export const categories = [
  { name: 'Mode', icon: 'shirt-outline' }, { name: 'Pagnes', icon: 'color-palette-outline' },
  { name: 'Électronique', icon: 'phone-portrait-outline' }, { name: 'Alimentation', icon: 'restaurant-outline' },
  { name: 'Beauté', icon: 'flower-outline' }, { name: 'Maison', icon: 'home-outline' },
];
export const sellers = [
  { id: 's1', name: 'Boutique Akossiwa', city: 'Lomé, Bè', cert: true, rating: 4.8, desc: 'Mode et pagnes créés par des couturières togolaises.' },
  { id: 's2', name: 'Lomé Tech', city: 'Lomé, Tokoin', cert: true, rating: 4.7, desc: 'Smartphones et accessoires, garantie 6 mois.' },
  { id: 's3', name: 'Marché Bio Kpalimé', city: 'Kpalimé', cert: true, rating: 4.9, desc: 'Produits frais directement du Plateau.' },
  { id: 's4', name: 'Déco Togo', city: 'Lomé, Adidogomé', cert: false, rating: 4.4, desc: 'Meubles et décoration artisanaux.' },
  { id: 's5', name: "Karité d'Or", city: 'Kara', cert: true, rating: 4.6, desc: 'Soins naturels à base de karité et de coco.' },
];
// Images provisoires (16 URLs fournies), réparties sur les 21 produits. À remplacer plus tard.
export const IMG = ["https://www.lomeplus.com/articles/20260818165256_JT4cnvFfBjXmDZvi.jpeg", "https://www.lomeplus.com/articles/20261021130453_sMqrrm8g4ILHaB88.jpeg", "https://www.lomeplus.com/articles/20260804120632_yxDXedVcepnwpPji.jpg", "https://www.lomeplus.com/articles/20261011041954_tg8Jw2UiCJsAjZLc.jpg", "https://www.lomeplus.com/articles/20261015235318_7I5qehENUgK2Q436.jpg", "https://www.lomeplus.com/articles/20261018162308_diR7h2TDupLdw8oG.jpg", "https://www.lomeplus.com/articles/20260929225200_0EonXO5iD1xoPQff.jpg", "https://www.lomeplus.com/articles/20260930112849_wb8CoYHUewjtXryn.jpg", "https://www.lomeplus.com/articles/20261001102300_Jes3Dg7e6O6A4Q31.jpg", "https://www.lomeplus.com/articles/20261009115352_J7Y7Ej3bbUTjoQ92.jpg", "https://www.lomeplus.com/articles/20261010214658_dCXi21rQ84xvFd4F.jpg", "https://www.lomeplus.com/articles/20260913093638_0H5aLEL4W5ixB70W.jpg", "https://www.lomeplus.com/articles/20260915221130_aXLCEH69zUczZ1CA.jpeg", "https://www.lomeplus.com/articles/20260916072151_zmxXL4BtjHFHkUNk.jpg", "https://www.lomeplus.com/articles/20260916072741_JQSEdk3PmmVg623R.jpg", "https://www.lomeplus.com/articles/20260916073614_hcilpycDjQJNJ8Eq.jpg"];
// id, nom, catégorie, prix, vendeur, note, icône, description, caractéristique
const P = [
  ['1', 'Chemise brodée bazin riche', 'Mode', 25000, 's1', 4.7, 'shirt-outline', 'Chemise en bazin riche avec broderies faites main.', ['Matière', 'Bazin riche']],
  ['2', 'Sandales en cuir artisanal', 'Mode', 9000, 's1', 4.5, 'footsteps-outline', 'Sandales confortables en cuir véritable.', ['Matière', 'Cuir']],
  ['3', 'Sac à main wax', 'Mode', 15000, 's1', 4.6, 'bag-handle-outline', 'Sac doublé en tissu wax, fermeture éclair.', ['Dimensions', '30 x 22 cm']],
  ['4', 'Robe cocktail wax', 'Mode', 22000, 's1', 4.8, 'shirt-outline', 'Robe cintrée sur mesure, plusieurs tailles.', ['Tailles', 'S à XXL']],
  ['5', 'Pagne Wax Premium 6 yards', 'Pagnes', 12000, 's1', 4.9, 'color-palette-outline', 'Pagne 100 % coton, couleurs vives et durables.', ['Longueur', '6 yards']],
  ['6', 'Pagne Kente tissé', 'Pagnes', 35000, 's1', 4.8, 'color-palette-outline', 'Tissage traditionnel, pièce unique.', ['Tissage', 'Manuel']],
  ['7', 'Ensemble pagne couple', 'Pagnes', 28000, 's1', 4.6, 'people-outline', 'Tenue assortie homme et femme.', ['Pièces', '2']],
  ['8', 'Smartphone 128 Go', 'Électronique', 85000, 's2', 4.6, 'phone-portrait-outline', 'Écran 6,5 pouces, double SIM, grande batterie.', ['Stockage', '128 Go']],
  ['9', 'Écouteurs sans fil', 'Électronique', 14000, 's2', 4.4, 'headset-outline', 'Bluetooth 5, réduction de bruit, étui de charge.', ['Autonomie', '20 h']],
  ['10', 'Chargeur solaire 20 000 mAh', 'Électronique', 10000, 's2', 4.5, 'sunny-outline', 'Batterie externe solaire, idéale en coupure.', ['Capacité', '20 000 mAh']],
  ['11', 'Montre connectée', 'Électronique', 18000, 's2', 4.3, 'watch-outline', 'Suivi sportif et notifications.', ['Étanchéité', 'IP67']],
  ['12', 'Enceinte Bluetooth', 'Électronique', 16000, 's2', 4.5, 'volume-high-outline', 'Son puissant, 12 h d\'autonomie.', ['Puissance', '20 W']],
  ['13', 'Panier de légumes frais', 'Alimentation', 4500, 's3', 4.9, 'leaf-outline', 'Légumes de saison cultivés sans pesticides.', ['Poids', '5 kg']],
  ['14', 'Miel pur de Kloto', 'Alimentation', 3500, 's3', 4.8, 'water-outline', 'Miel naturel récolté localement.', ['Contenance', '500 g']],
  ['15', 'Ananas de Kpalimé (lot de 3)', 'Alimentation', 2500, 's3', 4.7, 'nutrition-outline', 'Ananas sucrés cueillis à maturité.', ['Quantité', '3 fruits']],
  ['16', 'Café du Plateau 1 kg', 'Alimentation', 5000, 's3', 4.6, 'cafe-outline', 'Café torréfié, arôme corsé.', ['Poids', '1 kg']],
  ['17', 'Beurre de karité pur', 'Beauté', 3000, 's5', 4.7, 'flower-outline', 'Karité non raffiné pour peau et cheveux.', ['Contenance', '250 g']],
  ['18', 'Savon noir artisanal', 'Beauté', 1500, 's5', 4.5, 'flower-outline', 'Savon traditionnel nettoyant et doux.', ['Poids', '150 g']],
  ['19', 'Huile de coco vierge', 'Beauté', 4000, 's5', 4.6, 'water-outline', 'Pressée à froid, multi-usages.', ['Contenance', '500 ml']],
  ['20', 'Fauteuil en rotin', 'Maison', 38000, 's4', 4.4, 'cube-outline', 'Fauteuil tressé à la main, très solide.', ['Matière', 'Rotin']],
  ['21', 'Set de 6 assiettes', 'Maison', 12500, 's4', 4.3, 'restaurant-outline', 'Assiettes en céramique décorée.', ['Pièces', '6']],
  ['22', 'Boubou brodé homme', 'Mode', 30000, 's1', 4.7, 'shirt-outline', 'Boubou trois pièces brodé, coupe ample et élégante.', ['Pièces', '3']],
  ['23', 'Casquette brodée Togo', 'Mode', 4500, 's1', 4.4, 'shirt-outline', 'Casquette réglable en coton avec broderie aux couleurs du pays.', ['Taille', 'Réglable']],
  ['24', 'Ensemble enfant en wax', 'Mode', 11000, 's1', 4.6, 'happy-outline', 'Ensemble deux pièces pour enfant, tissu doux.', ['Âges', '2 à 10 ans']],
  ['25', 'Pagne Hollandais 6 yards', 'Pagnes', 40000, 's1', 4.9, 'color-palette-outline', 'Pagne haut de gamme aux motifs exclusifs.', ['Longueur', '6 yards']],
  ['26', 'Pagne Bogolan artisanal', 'Pagnes', 18000, 's1', 4.5, 'color-palette-outline', 'Teinture traditionnelle à la main, motifs géométriques.', ['Teinture', 'Naturelle']],
  ['27', 'Foulard en wax', 'Pagnes', 5500, 's1', 4.4, 'color-palette-outline', 'Foulard léger, parfait pour assortir une tenue.', ['Dimensions', '90 x 90 cm']],
  ['28', 'Ordinateur portable 15 pouces', 'Électronique', 245000, 's2', 4.5, 'laptop-outline', 'Ordinateur pour le travail et les études, SSD rapide.', ['Mémoire', '8 Go / 256 Go SSD']],
  ['29', 'Tablette 10 pouces', 'Électronique', 95000, 's2', 4.4, 'tablet-portrait-outline', 'Grand écran, idéale pour lire et regarder des vidéos.', ['Stockage', '64 Go']],
  ['30', 'Ventilateur rechargeable', 'Électronique', 22000, 's2', 4.6, 'flash-outline', 'Ventilateur sur batterie, utile pendant les coupures.', ['Autonomie', '8 h']],
  ['31', 'Batterie externe 10 000 mAh', 'Électronique', 8500, 's2', 4.3, 'battery-charging-outline', 'Compacte, avec deux ports USB.', ['Capacité', '10 000 mAh']],
  ['32', 'Riz local parfumé 25 kg', 'Alimentation', 14000, 's3', 4.6, 'basket-outline', 'Riz de qualité supérieure, grains longs.', ['Poids', '25 kg']],
  ['33', 'Huile de palme rouge 1 L', 'Alimentation', 2500, 's3', 4.7, 'water-outline', 'Huile artisanale non raffinée.', ['Contenance', '1 L']],
  ['34', 'Piment moulu artisanal', 'Alimentation', 1200, 's3', 4.5, 'flame-outline', 'Piment séché et moulu, goût relevé.', ['Poids', '200 g']],
  ['35', 'Gari de Tsévié 5 kg', 'Alimentation', 3000, 's3', 4.6, 'restaurant-outline', 'Gari croustillant, fabriqué localement.', ['Poids', '5 kg']],
  ['36', 'Gel douche au karité', 'Beauté', 2500, 's5', 4.5, 'flower-outline', 'Gel douche hydratant, parfum doux.', ['Contenance', '400 ml']],
  ['37', 'Lait corporel au karité', 'Beauté', 3500, 's5', 4.6, 'flower-outline', 'Lait nourrissant pour peaux sèches.', ['Contenance', '300 ml']],
  ['38', 'Huile de ricin pour cheveux', 'Beauté', 3000, 's5', 4.4, 'water-outline', 'Huile pure pour fortifier les cheveux.', ['Contenance', '250 ml']],
  ['39', 'Lampe en raphia', 'Maison', 9000, 's4', 4.4, 'bulb-outline', 'Lampe décorative tressée à la main.', ['Hauteur', '45 cm']],
  ['40', 'Natte tressée', 'Maison', 6500, 's4', 4.5, 'grid-outline', 'Natte résistante pour la maison comme en plein air.', ['Dimensions', '180 x 120 cm']],
];
// `image` : mettre une URL ou require('../assets/products/x.jpg'). Sinon une illustration icône s'affiche.
export const products = P.map(([id, name, cat, price, seller, rating, icon, desc, spec], i) => ({
  id, name, cat, price, seller, rating, icon, desc, image: IMG[i % IMG.length],
  promo: i % 3 === 2 ? 15 : 0, oldPrice: Math.round(price / 0.85 / 100) * 100,
  specs: [spec, ['Livraison', 'Lomé 24-48 h'], ['Garantie', 'Retour sous 7 jours']],
  gallery: [0, 1, 2].map((k) => IMG[(i + k * 5) % IMG.length]),
  reviews: [['Kossi A.', 5, 'Très bonne qualité, livraison rapide.'], ['Afi M.', 4, 'Conforme à la description.']],
}));
export const ads = [
  { img: require('../assets/ads/ad1.png'), cat: 'Mode' },
  { img: require('../assets/ads/ad2.png'), cat: 'Électronique' },
  { img: require('../assets/ads/ad3.png'), cat: null },
];
export const fcfa = (v) => `${String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
