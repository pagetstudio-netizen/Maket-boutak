export const APP_DOWNLOAD_LINK = 'https://myteko.africa/app/teko.html';

export function buildReferralShareMessage(code) {
  return `Rejoins-moi sur Tekomarket, l’application togolaise qui rapproche clients, vendeurs et livreurs ! Découvre des produits près de chez toi, commande en quelques gestes ou crée ta boutique en ligne pour présenter tes articles à de nouveaux clients. Avec Tekomarket, le commerce local avance ensemble. Inscris-toi avec mon code de parrainage : ${String(code || '').trim()}. À très vite sur Tekomarket !\n\nTélécharge l’application TEKO ici : ${APP_DOWNLOAD_LINK}`;
}
