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
];
// `image` : mettre une URL ou require('../assets/products/x.jpg'). Sinon une illustration icône s'affiche.
export const products = P.map(([id, name, cat, price, seller, rating, icon, desc, spec]) => ({
  id, name, cat, price, seller, rating, icon, desc, image: null,
  specs: [spec, ['Livraison', 'Lomé 24-48 h'], ['Garantie', 'Retour sous 7 jours']],
  gallery: [null, null, null],
  reviews: [['Kossi A.', 5, 'Très bonne qualité, livraison rapide.'], ['Afi M.', 4, 'Conforme à la description.']],
}));
export const ads = [
  { img: require('../assets/ads/ad1.png'), cat: 'Mode' },
  { img: require('../assets/ads/ad2.png'), cat: 'Électronique' },
  { img: require('../assets/ads/ad3.png'), cat: null },
];
export const fcfa = (v) => `${String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
