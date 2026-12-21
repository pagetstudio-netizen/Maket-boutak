import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { useCart } from '../cart';
import { tekoApi } from '../tekoApi';
import { accent, colors, tints } from '../theme';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';
import { fcfa } from '../demo';

const REPORT_REASONS = [
  'Comportement inapproprié ou harcèlement',
  'Tentative de paiement hors TEKO / arnaque',
  'Produit trompeur ou non conforme',
  'Spam ou messages abusifs',
  'Autre motif',
];

function formatTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function getOfferHeaderText(offer) {
  if (!offer) return '';
  if (offer.status === 'accepted') return 'Offre acceptée · Valable 24h';
  if (offer.status === 'used') return 'Offre utilisée sur une commande';
  if (offer.status === 'declined') return 'Offre refusée';
  if (offer.status === 'superseded') return 'Ancienne proposition';
  if (offer.status === 'expired') return 'Offre expirée';
  return offer.proposerRole === 'seller'
    ? 'Offre du vendeur · Valable 24h'
    : 'Offre du client · Valable 24h';
}

export default function NegotiationChatScreen({ navigation, route }) {
  const { user, catalog, add, showActionFeedback } = useCart();
  const initialConversationId = route?.params?.conversationId || null;
  const initialProductId = route?.params?.productId || null;

  const [conversationId, setConversationId] = useState(initialConversationId);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [moderationWarning, setModerationWarning] = useState(null);

  const [offerModalVisible, setOfferModalVisible] = useState(false);
  const [offerPriceInput, setOfferPriceInput] = useState('');
  const [offerNoteInput, setOfferNoteInput] = useState('');
  const [offerError, setOfferError] = useState('');
  const [submittingOffer, setSubmittingOffer] = useState(false);

  const [menuVisible, setMenuVisible] = useState(false);
  const [closeConfirmVisible, setCloseConfirmVisible] = useState(false);
  const [closingConversation, setClosingConversation] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const listRef = useRef(null);

  const loadConversation = useCallback(async (id, { silent = false } = {}) => {
    if (!id) return;
    if (!silent) {
      setLoading(true);
      setLoadError('');
    }
    try {
      const data = await tekoApi(`/v1/negotiations/${encodeURIComponent(id)}`);
      setConversation(data.conversation || null);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setOffers(Array.isArray(data.offers) ? data.offers : []);
    } catch (error) {
      if (!silent) setLoadError(error.message || 'Impossible de charger la discussion.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        let targetId = initialConversationId;
        if (!targetId && initialProductId) {
          const started = await tekoApi('/v1/negotiations', {
            method: 'POST',
            body: { productId: initialProductId },
          });
          targetId = started?.conversationId || null;
          if (!cancelled) setConversationId(targetId);
        }
        if (targetId && !cancelled) {
          await loadConversation(targetId);
        } else if (!cancelled) {
          setLoading(false);
          setLoadError('Discussion introuvable.');
        }
      } catch (error) {
        if (!cancelled) {
          setLoading(false);
          setLoadError(error.message || 'Impossible d’ouvrir la discussion.');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, initialConversationId, initialProductId, loadConversation]);

  useEffect(() => {
    if (!conversationId || !user?.id) return undefined;
    const interval = setInterval(() => {
      void loadConversation(conversationId, { silent: true });
    }, 6000);
    return () => clearInterval(interval);
  }, [conversationId, user?.id, loadConversation]);

  const offersById = useMemo(() => {
    const map = new Map();
    for (const offer of offers) map.set(offer.id, offer);
    return map;
  }, [offers]);

  const latestActiveOffer = useMemo(
    () => offers.find((item) => item.status === 'pending' || item.status === 'accepted') || null,
    [offers],
  );

  const isBuyer = conversation?.role === 'buyer';
  const headerTitle = isBuyer
    ? (conversation?.shop?.name || 'Boutique TEKO')
    : (conversation?.buyerName || 'Client TEKO');
  const headerSubtitle = isBuyer
    ? (conversation?.shop?.verified ? 'Vendeur Vérifié' : 'Boutique TEKO')
    : 'Client acheteur';

  const openSellerProfile = () => {
    setMenuVisible(false);
    if (!conversation?.shopId) return;
    navigation.navigate('SellerProfile', { id: conversation.shopId });
  };

  const openProduct = () => {
    setMenuVisible(false);
    if (!conversation?.productId) return;
    navigation.navigate('Product', { id: conversation.productId });
  };

  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || !conversationId || sending) return;
    setSending(true);
    setModerationWarning(null);
    try {
      const response = await tekoApi(`/v1/negotiations/${encodeURIComponent(conversationId)}/messages`, {
        method: 'POST',
        body: { body: text },
      });
      setDraft('');
      if (response?.message) {
        setMessages((list) => [...list, response.message]);
      } else {
        await loadConversation(conversationId, { silent: true });
      }
    } catch (error) {
      if (error.code === 'CONTACT_SHARING_BLOCKED') {
        setModerationWarning({
          message: error.message,
          attemptNumber: error.data?.attemptNumber || 1,
          warningLevel: error.data?.warningLevel || 'notice',
        });
      } else {
        showActionFeedback('Envoi impossible', error.message || 'Votre message n’a pas pu être envoyé.', 'alert-circle-outline', 'error');
      }
    } finally {
      setSending(false);
    }
  };

  const openOfferModal = () => {
    setOfferError('');
    setOfferNoteInput('');
    const base = conversation?.product?.price || 0;
    setOfferPriceInput(base > 100 ? String(Math.round(base * 0.9)) : '');
    setOfferModalVisible(true);
  };

  const submitOffer = async () => {
    if (!conversationId || submittingOffer) return;
    const price = Number(String(offerPriceInput).replace(/\s+/g, ''));
    const original = Number(conversation?.product?.price || 0);
    if (!Number.isSafeInteger(price) || price < 1) {
      setOfferError('Saisissez un montant entier supérieur à 0 F CFA.');
      return;
    }
    if (original > 0 && price >= original) {
      setOfferError(`Le prix proposé doit être inférieur à ${fcfa(original)}.`);
      return;
    }
    setSubmittingOffer(true);
    setOfferError('');
    try {
      await tekoApi(`/v1/negotiations/${encodeURIComponent(conversationId)}/offers`, {
        method: 'POST',
        body: { proposedPrice: price, note: offerNoteInput.trim() },
      });
      setOfferModalVisible(false);
      await loadConversation(conversationId, { silent: true });
      showActionFeedback('Offre envoyée', `Proposition de ${fcfa(price)} envoyée (valable 24 h).`, 'pricetag-outline');
    } catch (error) {
      setOfferError(error.message || 'Impossible d’envoyer cette proposition.');
    } finally {
      setSubmittingOffer(false);
    }
  };

  const goCheckoutWithOffer = (offer) => {
    if (!offer || !conversation?.product) return;
    const catalogProduct = (catalog?.products || []).find((item) => item.id === conversation.productId);
    const productForCart = catalogProduct || {
      id: conversation.product.id,
      shopId: conversation.shopId,
      sellerId: conversation.sellerId,
      name: conversation.product.name,
      price: conversation.product.price,
      image: conversation.product.image,
      shopName: conversation.shop?.name,
    };
    add(productForCart);
    navigation.navigate('Checkout', {
      negotiationOffer: {
        id: offer.id,
        productId: offer.productId,
        proposedPrice: offer.proposedPrice,
        originalPrice: offer.originalPrice,
      },
    });
  };

  const respondToOffer = async (offer, action, { launchCheckout = false } = {}) => {
    if (!conversationId || !offer?.id) return;
    try {
      const response = await tekoApi(
        `/v1/negotiations/${encodeURIComponent(conversationId)}/offers/${encodeURIComponent(offer.id)}/respond`,
        { method: 'POST', body: { action } },
      );
      await loadConversation(conversationId, { silent: true });
      if (action === 'accept') {
        showActionFeedback('Offre acceptée', `Prix validé : ${fcfa(offer.proposedPrice)} (valable 24 h).`, 'checkmark-circle-outline');
        if (launchCheckout && isBuyer) {
          goCheckoutWithOffer(response?.offer || { ...offer, status: 'accepted' });
        }
      } else {
        showActionFeedback('Offre refusée', 'Vous pouvez proposer un autre montant dans la discussion.', 'close-circle-outline', 'warning');
      }
    } catch (error) {
      showActionFeedback('Action impossible', error.message || 'Impossible de répondre à cette offre.', 'alert-circle-outline', 'error');
    }
  };

  const submitCloseConversation = async () => {
    if (!conversationId || closingConversation) return;
    setClosingConversation(true);
    try {
      await tekoApi(`/v1/negotiations/${encodeURIComponent(conversationId)}`, {
        method: 'DELETE',
      });
      setCloseConfirmVisible(false);
      showActionFeedback(
        'Discussion fermée',
        'La discussion et tous ses messages ont été supprimés de la base de données.',
        'trash-outline',
      );
      goBackOrNavigate(navigation, 'NegotiationsInbox');
    } catch (error) {
      showActionFeedback('Fermeture impossible', error.message || 'Impossible de fermer cette discussion.', 'alert-circle-outline', 'error');
    } finally {
      setClosingConversation(false);
    }
  };

  const submitReport = async () => {
    if (!conversationId || submittingReport) return;
    setSubmittingReport(true);
    try {
      await tekoApi(`/v1/negotiations/${encodeURIComponent(conversationId)}/report`, {
        method: 'POST',
        body: { reason: reportReason, details: reportDetails.trim() },
      });
      setReportVisible(false);
      setReportDetails('');
      showActionFeedback('Signalement envoyé', 'Notre équipe de modération TEKO examinera cette discussion.', 'shield-checkmark-outline');
    } catch (error) {
      showActionFeedback('Signalement impossible', error.message || 'Réessayez dans un instant.', 'alert-circle-outline', 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  if (!user) {
    return (
      <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
        <View style={s.header}>
          <BackButton onPress={() => goBackOrNavigate(navigation, 'Client')} style={s.iconBtn} color={colors.black} />
          <Text style={s.headerName}>Discussion TEKO</Text>
          <View style={s.iconBtn} />
        </View>
        <View style={s.centerState}>
          <Ionicons name="chatbubbles-outline" size={38} color={colors.forest} />
          <Text style={s.stateTitle}>Connectez-vous pour négocier</Text>
          <Text style={s.stateSub}>Connectez-vous à votre compte TEKO pour discuter avec le vendeur et proposer un prix.</Text>
          <Pressable onPress={() => navigation.navigate('Login')} style={s.primaryPillBtn} accessibilityRole="button">
            <Text style={s.primaryPillText}>Se connecter</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const renderMessageItem = ({ item }) => {
    const mine = item.senderId === user.id;
    const linkedOffer = item.offerId ? offersById.get(item.offerId) : null;
    const showOfferCard = item.kind === 'offer' && linkedOffer;

    return (
      <View style={s.msgBlock}>
        {!!item.body && (
          <View style={[s.bubbleRow, mine ? s.bubbleRowMine : s.bubbleRowOther]}>
            {!mine && (
              <Pressable onPress={isBuyer ? openSellerProfile : undefined} style={s.smallAvatar}>
                {conversation?.shop?.logo && isBuyer ? (
                  <Image source={{ uri: conversation.shop.logo }} style={s.smallAvatarImg} />
                ) : (
                  <Ionicons name={isBuyer ? 'storefront-outline' : 'person-outline'} size={15} color={colors.forest} />
                )}
              </Pressable>
            )}
            <View style={[s.bubble, mine ? s.bubbleMine : s.bubbleOther]}>
              <Text style={[s.bubbleText, mine ? s.bubbleTextMine : s.bubbleTextOther]}>{item.body}</Text>
              <Text style={[s.bubbleTime, mine ? s.bubbleTimeMine : s.bubbleTimeOther]}>
                {formatTime(item.createdAt)}{mine ? ' ✓✓' : ''}
              </Text>
            </View>
          </View>
        )}

        {showOfferCard && (
          <OfferCard
            offer={linkedOffer}
            currentUserId={user.id}
            isBuyer={isBuyer}
            onAcceptAndPay={() => respondToOffer(linkedOffer, 'accept', { launchCheckout: true })}
            onAccept={() => respondToOffer(linkedOffer, 'accept')}
            onDecline={() => respondToOffer(linkedOffer, 'decline')}
            onCounter={openOfferModal}
            onPayAccepted={() => goCheckoutWithOffer(linkedOffer)}
          />
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <View style={s.header}>
        <BackButton onPress={() => goBackOrNavigate(navigation, 'Client')} style={s.iconBtn} color={colors.black} />
        <Pressable
          onPress={isBuyer ? openSellerProfile : undefined}
          style={s.headerIdentity}
          accessibilityRole="button"
          accessibilityLabel={isBuyer ? 'Voir le profil du vendeur' : headerTitle}
        >
          <View style={s.avatarWrap}>
            {conversation?.shop?.logo && isBuyer ? (
              <Image source={{ uri: conversation.shop.logo }} style={s.avatarImg} />
            ) : (
              <Ionicons name={isBuyer ? 'storefront' : 'person'} size={18} color={colors.forest} />
            )}
            <View style={s.onlineDotAvatar} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.headerName} numberOfLines={1}>{headerTitle}</Text>
            <View style={s.verifiedRow}>
              {isBuyer && conversation?.shop?.verified && (
                <Ionicons name="star" size={12} color="#F2BD53" />
              )}
              <Text style={s.headerSub} numberOfLines={1}>{headerSubtitle}</Text>
            </View>
          </View>
        </Pressable>
        <Pressable onPress={() => setMenuVisible(true)} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Options de la discussion">
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.black} />
        </Pressable>
      </View>

      <View style={s.statusStrip}>
        <View style={s.onlineBadge}>
          <View style={s.onlineDot} />
          <Text style={s.onlineText}>En ligne</Text>
        </View>
        <View style={s.brandMark}>
          <Ionicons name="shield-checkmark-outline" size={13} color={colors.forest} />
          <Text style={s.brandMarkText}>TEKO</Text>
        </View>
      </View>

      {conversation?.product && (
        <Pressable onPress={openProduct} style={s.productPinCard} accessibilityRole="button" accessibilityLabel="Voir le produit">
          <View style={s.productThumbWrap}>
            {conversation.product.image ? (
              <Image source={{ uri: conversation.product.image }} style={s.productThumb} resizeMode="cover" />
            ) : (
              <Ionicons name="cube-outline" size={22} color={colors.forest} />
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.productTitle} numberOfLines={1}>{conversation.product.name}</Text>
            <Text style={s.productPrice}>{fcfa(conversation.product.price)}</Text>
            <View style={s.negotiablePill}>
              <Text style={s.negotiablePillText}>Négociable</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      )}

      {isBuyer && (
        <View style={s.paymentSafetyCards}>
          <View style={s.paymentSafetyCard}>
            <View style={s.paymentSafetyIcon}>
              <Ionicons name="call-outline" size={16} color={colors.forest} />
            </View>
            <View style={s.paymentSafetyCopy}>
              <Text style={s.paymentSafetyTitle}>Ne payez pas sur un numéro personnel</Text>
              <Text style={s.paymentSafetyText}>
                N’envoyez jamais d’argent au vendeur par son numéro ou ses contacts personnels.
              </Text>
            </View>
          </View>
          <View style={s.paymentSafetyCard}>
            <View style={s.paymentSafetyIcon}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.forest} />
            </View>
            <View style={s.paymentSafetyCopy}>
              <Text style={s.paymentSafetyTitle}>Paiement uniquement via TEKO</Text>
              <Text style={s.paymentSafetyText}>
                Les paiements hors de l’application ne sont ni suivis ni couverts par TEKO. TEKO ne peut pas en être responsable.
              </Text>
            </View>
          </View>
        </View>
      )}

      {loading ? (
        <View style={s.centerState}>
          <ActivityIndicator size="large" color={colors.forest} />
        </View>
      ) : loadError ? (
        <View style={s.centerState}>
          <Ionicons name="alert-circle-outline" size={34} color="#B42318" />
          <Text style={s.stateTitle}>{loadError}</Text>
          <Pressable onPress={() => conversationId && void loadConversation(conversationId)} style={s.primaryPillBtn}>
            <Text style={s.primaryPillText}>Réessayer</Text>
          </Pressable>
        </View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={10}>
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessageItem}
            contentContainerStyle={s.chatList}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            ListEmptyComponent={(
              <View style={s.emptyChat}>
                <Text style={s.emptyChatText}>
                  Démarrez la discussion ou cliquez sur « Proposer un prix » pour faire une offre directement au vendeur.
                </Text>
              </View>
            )}
            ListFooterComponent={
              latestActiveOffer && !messages.some((m) => m.kind === 'offer' && m.offerId === latestActiveOffer.id) ? (
                <OfferCard
                  offer={latestActiveOffer}
                  currentUserId={user.id}
                  isBuyer={isBuyer}
                  onAcceptAndPay={() => respondToOffer(latestActiveOffer, 'accept', { launchCheckout: true })}
                  onAccept={() => respondToOffer(latestActiveOffer, 'accept')}
                  onDecline={() => respondToOffer(latestActiveOffer, 'decline')}
                  onCounter={openOfferModal}
                  onPayAccepted={() => goCheckoutWithOffer(latestActiveOffer)}
                />
              ) : null
            }
          />

          <View style={s.composerContainer}>
            {moderationWarning && (
              <View style={s.moderationBanner} accessibilityRole="alert">
                <Ionicons name="shield-outline" size={18} color="#9A3412" />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.moderationBannerText}>{moderationWarning.message}</Text>
                  {moderationWarning.attemptNumber >= 2 && (
                    <Text style={s.moderationAttemptText}>
                      Avertissement #{moderationWarning.attemptNumber} — Les récidives répétées sont transmises à la modération TEKO.
                    </Text>
                  )}
                </View>
                <Pressable onPress={() => setModerationWarning(null)} accessibilityRole="button" accessibilityLabel="Fermer l’avertissement">
                  <Ionicons name="close" size={18} color="#9A3412" />
                </Pressable>
              </View>
            )}
            <Pressable onPress={openOfferModal} style={s.proposePill} accessibilityRole="button" accessibilityLabel="Proposer un prix">
              <Ionicons name="pricetag-outline" size={14} color={colors.forest} />
              <Text style={s.proposePillText}>Proposer un prix</Text>
            </Pressable>
            <View style={s.inputRow}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Écrire un message…"
                placeholderTextColor={colors.muted}
                style={s.textInput}
                multiline
                maxLength={1000}
              />
              <Pressable
                onPress={sendMessage}
                disabled={!draft.trim() || sending}
                style={[s.sendBtn, (!draft.trim() || sending) && s.disabled]}
                accessibilityRole="button"
                accessibilityLabel="Envoyer le message"
              >
                <Ionicons name="send" size={18} color={colors.white} />
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      )}

      <Modal visible={offerModalVisible} transparent animationType="slide" onRequestClose={() => setOfferModalVisible(false)}>
        <View style={s.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setOfferModalVisible(false)} />
          <View style={s.sheet}>
            <View style={s.handle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>Proposer un prix</Text>
              <Pressable onPress={() => setOfferModalVisible(false)} style={s.closeBtn}>
                <Ionicons name="close" size={20} color={colors.black} />
              </Pressable>
            </View>
            {conversation?.product && (
              <Text style={s.sheetSub}>
                Prix initial : {fcfa(conversation.product.price)} · Offre valable 24 h
              </Text>
            )}
            <Text style={s.fieldLabel}>Montant proposé (F CFA)</Text>
            <TextInput
              value={offerPriceInput}
              onChangeText={(value) => { setOfferPriceInput(value); setOfferError(''); }}
              keyboardType="numeric"
              placeholder="Ex : 15000"
              style={s.modalInput}
            />
            <Text style={s.fieldLabel}>Message facultatif</Text>
            <TextInput
              value={offerNoteInput}
              onChangeText={setOfferNoteInput}
              placeholder="Ex : Je prends tout de suite à ce prix"
              style={s.modalInput}
              maxLength={300}
            />
            {!!offerError && <Text style={s.errorText}>{offerError}</Text>}
            <Pressable
              onPress={submitOffer}
              disabled={submittingOffer}
              style={[s.modalPrimary, submittingOffer && s.disabled]}
              accessibilityRole="button"
            >
              <Text style={s.modalPrimaryText}>{submittingOffer ? 'Envoi…' : 'Envoyer la proposition'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <View style={s.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setMenuVisible(false)} />
          <View style={s.sheet}>
            <View style={s.handle} />
            <Text style={s.sheetTitle}>Options de la discussion</Text>
            {isBuyer && (
              <Pressable onPress={openSellerProfile} style={s.menuOption} accessibilityRole="button">
                <Ionicons name="storefront-outline" size={20} color={colors.forest} />
                <Text style={s.menuOptionText}>Voir le profil du vendeur</Text>
              </Pressable>
            )}
            <Pressable onPress={openProduct} style={s.menuOption} accessibilityRole="button">
              <Ionicons name="cube-outline" size={20} color={colors.forest} />
              <Text style={s.menuOptionText}>Voir la fiche du produit</Text>
            </Pressable>
            <Pressable
              onPress={() => { setMenuVisible(false); setReportVisible(true); }}
              style={s.menuOption}
              accessibilityRole="button"
            >
              <Ionicons name="flag-outline" size={20} color="#B42318" />
              <Text style={[s.menuOptionText, { color: '#B42318' }]}>Signaler cette discussion</Text>
            </Pressable>
            <Pressable
              onPress={() => { setMenuVisible(false); setCloseConfirmVisible(true); }}
              style={s.menuOption}
              accessibilityRole="button"
            >
              <Ionicons name="trash-outline" size={20} color="#B42318" />
              <Text style={[s.menuOptionText, { color: '#B42318' }]}>Fermer et supprimer la discussion</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={closeConfirmVisible} transparent animationType="fade" onRequestClose={() => setCloseConfirmVisible(false)}>
        <View style={s.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setCloseConfirmVisible(false)} />
          <View style={s.sheet}>
            <View style={s.handle} />
            <Text style={s.sheetTitle}>Fermer cette discussion ?</Text>
            <Text style={s.sheetSub}>
              Tous les messages et propositions de cette discussion seront immédiatement supprimés de la base de données. Cette action est définitive.
            </Text>
            <Pressable
              onPress={submitCloseConversation}
              disabled={closingConversation}
              style={[s.modalDanger, closingConversation && s.disabled]}
              accessibilityRole="button"
            >
              <Text style={s.modalPrimaryText}>{closingConversation ? 'Suppression…' : 'Fermer et supprimer'}</Text>
            </Pressable>
            <Pressable
              onPress={() => setCloseConfirmVisible(false)}
              style={[s.modalPrimary, { backgroundColor: colors.softGreen }]}
              accessibilityRole="button"
            >
              <Text style={[s.modalPrimaryText, { color: colors.forest }]}>Annuler</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={reportVisible} transparent animationType="slide" onRequestClose={() => setReportVisible(false)}>
        <View style={s.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setReportVisible(false)} />
          <View style={s.sheet}>
            <View style={s.handle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>Signaler la discussion</Text>
              <Pressable onPress={() => setReportVisible(false)} style={s.closeBtn}>
                <Ionicons name="close" size={20} color={colors.black} />
              </Pressable>
            </View>
            {REPORT_REASONS.map((reason) => (
              <Pressable
                key={reason}
                onPress={() => setReportReason(reason)}
                style={[s.reasonChip, reportReason === reason && s.reasonChipSelected]}
                accessibilityRole="button"
              >
                <Ionicons
                  name={reportReason === reason ? 'radio-button-on' : 'radio-button-off'}
                  size={17}
                  color={colors.forest}
                />
                <Text style={s.reasonText}>{reason}</Text>
              </Pressable>
            ))}
            <TextInput
              value={reportDetails}
              onChangeText={setReportDetails}
              placeholder="Précisions facultatives…"
              style={[s.modalInput, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]}
              multiline
              maxLength={500}
            />
            <Pressable
              onPress={submitReport}
              disabled={submittingReport}
              style={[s.modalDanger, submittingReport && s.disabled]}
              accessibilityRole="button"
            >
              <Text style={s.modalPrimaryText}>{submittingReport ? 'Envoi…' : 'Envoyer le signalement'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function OfferCard({ offer, currentUserId, isBuyer, onAcceptAndPay, onAccept, onDecline, onCounter, onPayAccepted }) {
  const fromOther = offer.proposerId !== currentUserId;
  const isPending = offer.status === 'pending';
  const isAccepted = offer.status === 'accepted';

  return (
    <View style={s.offerCard}>
      <View style={s.offerHeader}>
        <Ionicons name="time-outline" size={14} color={colors.forest} />
        <Text style={s.offerHeaderText}>{getOfferHeaderText(offer)}</Text>
      </View>
      <View style={s.offerBody}>
        <Text style={s.offerLabel}>Prix proposé</Text>
        <View style={s.offerPriceRow}>
          <Text style={s.offerProposedPrice}>{fcfa(offer.proposedPrice)}</Text>
          <Text style={s.offerOriginalPrice}>{fcfa(offer.originalPrice)}</Text>
        </View>

        {isPending && fromOther && (
          <View style={s.offerActions}>
            <Pressable
              onPress={isBuyer ? onAcceptAndPay : onAccept}
              style={s.offerAcceptBtn}
              accessibilityRole="button"
            >
              <Text style={s.offerAcceptText}>{isBuyer ? 'Accepter et payer' : 'Accepter l’offre'}</Text>
            </Pressable>
            <Pressable onPress={onCounter} style={s.offerCounterBtn} accessibilityRole="button">
              <Text style={s.offerCounterText}>Contre-offre</Text>
            </Pressable>
          </View>
        )}

        {isPending && fromOther && (
          <Pressable onPress={onDecline} style={s.declineLink} accessibilityRole="button">
            <Text style={s.declineLinkText}>Refuser cette proposition</Text>
          </Pressable>
        )}

        {isPending && !fromOther && (
          <Text style={s.offerWaitingText}>En attente de réponse de votre interlocuteur…</Text>
        )}

        {isAccepted && isBuyer && (
          <Pressable onPress={onPayAccepted} style={s.offerAcceptBtn} accessibilityRole="button">
            <Text style={s.offerAcceptText}>Payer {fcfa(offer.proposedPrice)}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  header: {
    minHeight: 62,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 6,
  },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  avatarWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.softGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: 38, height: 38, borderRadius: 19 },
  onlineDotAvatar: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22C55E',
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  headerName: { color: colors.black, fontSize: 15, fontWeight: '800' },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  headerSub: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  statusStrip: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2EE',
  },
  onlineBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
  onlineText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  brandMark: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  brandMarkText: { color: colors.forest, fontSize: 12, fontWeight: '900', letterSpacing: 0.5 },
  productPinCard: {
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 4,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  paymentSafetyCards: { marginHorizontal: 14, marginTop: 5, marginBottom: 4, gap: 6 },
  paymentSafetyCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: accent.gold,
    backgroundColor: tints[1],
  },
  paymentSafetyIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  paymentSafetyCopy: { flex: 1, gap: 2 },
  paymentSafetyTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  paymentSafetyText: { color: colors.black, fontSize: 11, lineHeight: 15, fontWeight: '500' },
  productThumbWrap: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  productThumb: { width: 52, height: 52 },
  productTitle: { color: colors.black, fontSize: 14, fontWeight: '800' },
  productPrice: { color: colors.muted, fontSize: 13, fontWeight: '700', marginTop: 1 },
  negotiablePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.softGreen,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  negotiablePillText: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  chatList: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 16, gap: 10 },
  msgBlock: { gap: 8 },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubbleRowOther: { justifyContent: 'flex-start' },
  smallAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.softGreen,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  smallAvatarImg: { width: 28, height: 28 },
  bubble: { maxWidth: '78%', borderRadius: 16, paddingHorizontal: 13, paddingVertical: 9 },
  bubbleMine: { backgroundColor: colors.forest, borderBottomRightRadius: 4 },
  bubbleOther: { backgroundColor: colors.white, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: '#EAECE8' },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  bubbleTextMine: { color: colors.white, fontWeight: '500' },
  bubbleTextOther: { color: colors.black, fontWeight: '500' },
  bubbleTime: { fontSize: 10, marginTop: 4, textAlign: 'right' },
  bubbleTimeMine: { color: 'rgba(255,255,255,0.68)' },
  bubbleTimeOther: { color: colors.muted },
  offerCard: {
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
    marginVertical: 2,
  },
  offerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.softGreen,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  offerHeaderText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  offerBody: { padding: 14, gap: 10 },
  offerLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  offerPriceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: -4 },
  offerProposedPrice: { color: colors.black, fontSize: 22, fontWeight: '900' },
  offerOriginalPrice: { color: colors.muted, fontSize: 14, textDecorationLine: 'line-through', fontWeight: '600' },
  offerActions: { flexDirection: 'row', gap: 10, marginTop: 2 },
  offerAcceptBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  offerAcceptText: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  offerCounterBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1.2,
    borderColor: colors.forest,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  offerCounterText: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  declineLink: { alignSelf: 'center', paddingVertical: 2 },
  declineLinkText: { color: '#B42318', fontSize: 12, fontWeight: '700' },
  offerWaitingText: { color: colors.muted, fontSize: 12, fontStyle: 'italic' },
  composerContainer: {
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 8,
  },
  moderationBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    padding: 11,
    borderRadius: 14,
    backgroundColor: '#FFF3E6',
    borderWidth: 1,
    borderColor: '#FDBA74',
  },
  moderationBannerText: { color: '#7C2D12', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  moderationAttemptText: { color: '#9A3412', fontSize: 11, lineHeight: 15, fontWeight: '800' },
  proposePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.softGreen,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  proposePillText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  textInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: '#DDE4DF',
    backgroundColor: '#FAFBFA',
    paddingHorizontal: 14,
    paddingVertical: 9,
    color: colors.black,
    fontSize: 14,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyChat: { padding: 24, alignItems: 'center' },
  emptyChatText: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  centerState: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 12 },
  stateTitle: { color: colors.black, fontSize: 18, fontWeight: '900', textAlign: 'center' },
  stateSub: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  primaryPillBtn: { minHeight: 46, paddingHorizontal: 24, borderRadius: 23, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  primaryPillText: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  disabled: { opacity: 0.45 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(10, 16, 13, 0.56)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, gap: 10 },
  handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#D7DDD9', alignSelf: 'center', marginBottom: 4 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { color: colors.black, fontSize: 18, fontWeight: '900' },
  sheetSub: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  closeBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { color: colors.black, fontSize: 13, fontWeight: '800', marginTop: 2 },
  modalInput: { minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: '#DDE4DF', backgroundColor: '#FAFBFA', paddingHorizontal: 13, color: colors.black, fontSize: 15 },
  errorText: { color: '#B42318', fontSize: 12, fontWeight: '700' },
  modalPrimary: { minHeight: 48, borderRadius: 15, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  modalDanger: { minHeight: 48, borderRadius: 15, backgroundColor: '#B42318', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  modalPrimaryText: { color: colors.white, fontSize: 14, fontWeight: '900' },
  menuOption: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F0F2EE' },
  menuOptionText: { color: colors.black, fontSize: 15, fontWeight: '700' },
  reasonChip: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  reasonChipSelected: { borderColor: colors.forest, backgroundColor: colors.softGreen },
  reasonText: { flex: 1, color: colors.black, fontSize: 13, fontWeight: '700' },
});
