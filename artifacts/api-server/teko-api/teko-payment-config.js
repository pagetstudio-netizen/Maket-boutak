const DEFAULT_PAYMENT_CONFIG = {
  configurationVersion: 1,
  protectionFeePercent: 3,
  sellerWithdrawalFeePercent: 4,
  sellerCollectionFeePercent: 0,
  countries: [
    {
      code: 'TG',
      name: 'Togo',
      currency: 'XOF',
      status: 'active',
      cashOnDeliveryEnabled: true,
      operators: [
        {
          id: 'mixx',
          name: 'Mixx by Yas',
          detail: 'Mobile Money',
          status: 'active',
          acceptsPayment: true,
          acceptsWithdrawal: true,
          minPaymentXof: null,
          maxPaymentXof: 1000000,
          minWithdrawalXof: 500,
          maxWithdrawalXof: 1000000,
        },
        {
          id: 'moov',
          name: 'Moov Money',
          detail: 'Flooz',
          status: 'active',
          acceptsPayment: true,
          acceptsWithdrawal: true,
          minPaymentXof: null,
          maxPaymentXof: 1000000,
          minWithdrawalXof: 500,
          maxWithdrawalXof: 1000000,
        },
      ],
    },
  ],
};

const VALID_STATUSES = new Set(['active', 'inactive', 'maintenance', 'setup']);

function configError(message, code = 'INVALID_PAYMENT_CONFIG') {
  return Object.assign(new Error(message), { status: 400, code });
}

function normalizeOptionalLimit(value, label) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw configError(`${label} must be an integer greater than or equal to zero, or empty.`);
  }
  return number;
}

function normalizePaymentConfig(input, { nextVersion } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw configError('Payment configuration is required.');
  }
  const countriesInput = Array.isArray(input.countries) ? input.countries : [];
  if (countriesInput.length > 100) throw configError('A maximum of 100 countries is supported.');
  const seenCountries = new Set();
  const seenOperators = new Set();
  const countries = countriesInput.map((country) => {
    if (!country || typeof country !== 'object' || Array.isArray(country)) {
      throw configError('Each country must be an object.');
    }
    const code = String(country.code || '').trim().toUpperCase();
    const name = String(country.name || '').trim();
    const currency = String(country.currency || '').trim().toUpperCase();
    const status = String(country.status || 'setup').trim().toLowerCase();
    if (!/^[A-Z]{2}$/.test(code)) throw configError('Country codes must use two ISO letters.');
    if (seenCountries.has(code)) throw configError(`Country ${code} is listed more than once.`);
    seenCountries.add(code);
    if (name.length < 2 || name.length > 80) throw configError(`Country ${code} needs a name between 2 and 80 characters.`);
    if (!/^[A-Z]{3}$/.test(currency)) throw configError(`Country ${code} needs a three-letter currency code.`);
    if (!VALID_STATUSES.has(status)) throw configError(`Country ${code} has an unsupported status.`);
    if (status === 'active' && currency !== 'XOF') {
      throw configError(`${code} cannot be activated until the marketplace supports its ${currency} currency.`);
    }
    const operatorsInput = Array.isArray(country.operators) ? country.operators : [];
    if (operatorsInput.length > 30) throw configError(`Country ${code} supports at most 30 operators.`);
    const operators = operatorsInput.map((operator) => {
      if (!operator || typeof operator !== 'object' || Array.isArray(operator)) {
        throw configError(`Each operator in ${code} must be an object.`);
      }
      const id = String(operator.id || '').trim().toLowerCase();
      const operatorName = String(operator.name || '').trim();
      const detail = String(operator.detail || '').trim();
      const operatorStatus = String(operator.status || 'inactive').trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]{1,59}$/.test(id)) {
        throw configError(`Operator IDs in ${code} must be stable lowercase identifiers.`);
      }
      if (id === 'cash') throw configError('The operator ID cash is reserved for cash on delivery.');
      if (seenOperators.has(id)) throw configError(`Operator ID ${id} is already used.`);
      seenOperators.add(id);
      if (operatorName.length < 2 || operatorName.length > 100) {
        throw configError(`Operator ${id} needs a name between 2 and 100 characters.`);
      }
      if (detail.length > 120) throw configError(`Operator ${id} detail is too long.`);
      if (!VALID_STATUSES.has(operatorStatus)) throw configError(`Operator ${id} has an unsupported status.`);
      const minPaymentXof = normalizeOptionalLimit(operator.minPaymentXof, `${id} minimum payment`);
      const maxPaymentXof = normalizeOptionalLimit(operator.maxPaymentXof, `${id} maximum payment`);
      const minWithdrawalXof = normalizeOptionalLimit(operator.minWithdrawalXof, `${id} minimum withdrawal`);
      const maxWithdrawalXof = normalizeOptionalLimit(operator.maxWithdrawalXof, `${id} maximum withdrawal`);
      if (minPaymentXof !== null && maxPaymentXof !== null && minPaymentXof > maxPaymentXof) {
        throw configError(`Operator ${id} minimum payment cannot exceed its maximum.`);
      }
      if (minWithdrawalXof !== null && maxWithdrawalXof !== null && minWithdrawalXof > maxWithdrawalXof) {
        throw configError(`Operator ${id} minimum withdrawal cannot exceed its maximum.`);
      }
      return {
        id,
        name: operatorName,
        detail,
        status: operatorStatus,
        acceptsPayment: operator.acceptsPayment === true,
        acceptsWithdrawal: operator.acceptsWithdrawal === true,
        minPaymentXof,
        maxPaymentXof,
        minWithdrawalXof,
        maxWithdrawalXof,
      };
    });
    return {
      code,
      name,
      currency,
      status,
      cashOnDeliveryEnabled: country.cashOnDeliveryEnabled === true,
      operators,
    };
  });

  const percentage = (key, label) => {
    const value = Number(input[key]);
    if (!Number.isFinite(value) || value < 0 || value > 100 || Math.round(value * 100) !== value * 100) {
      throw configError(`${label} must be a percentage from 0 to 100 with at most two decimals.`);
    }
    return value;
  };
  return {
    configurationVersion: Number.isSafeInteger(nextVersion)
      ? nextVersion
      : Math.max(1, Number(input.configurationVersion) || 1),
    protectionFeePercent: percentage('protectionFeePercent', 'Buyer protection fee'),
    sellerWithdrawalFeePercent: percentage('sellerWithdrawalFeePercent', 'Seller withdrawal fee'),
    sellerCollectionFeePercent: percentage('sellerCollectionFeePercent', 'Seller collection fee'),
    countries,
  };
}

function getDefaultPaymentConfig() {
  return JSON.parse(JSON.stringify(DEFAULT_PAYMENT_CONFIG));
}

async function readPaymentConfig(pool, { forUpdate = false } = {}) {
  const result = await pool.query(
    `SELECT setting_value, updated_at, updated_by_name
       FROM teko_runtime_settings
      WHERE setting_key = 'payment_config'${forUpdate ? ' FOR UPDATE' : ''}`,
  );
  const row = result.rows[0];
  return {
    config: row ? normalizePaymentConfig(row.setting_value) : getDefaultPaymentConfig(),
    updatedAt: row?.updated_at || null,
    updatedByName: row?.updated_by_name || null,
  };
}

function publicPaymentConfig(config) {
  return {
    configurationVersion: config.configurationVersion,
    protectionFeePercent: config.protectionFeePercent,
    sellerWithdrawalFeePercent: config.sellerWithdrawalFeePercent,
    sellerCollectionFeePercent: config.sellerCollectionFeePercent,
    countries: config.countries
      .filter((country) => country.status === 'active' || country.status === 'maintenance')
      .map((country) => ({
        ...country,
        operators: country.operators.filter((operator) => operator.status === 'active' || operator.status === 'maintenance'),
      })),
  };
}

function findPaymentCountry(config, countryCode) {
  return config.countries.find((country) => country.code === String(countryCode || '').toUpperCase()) || null;
}

function findUsablePaymentOperator(config, countryCode, operatorId, flow) {
  const country = findPaymentCountry(config, countryCode);
  if (!country || country.status !== 'active') {
    throw Object.assign(new Error('Les paiements ne sont pas disponibles dans ce pays.'), {
      status: 400,
      code: 'PAYMENT_COUNTRY_UNAVAILABLE',
    });
  }
  if (country.currency !== 'XOF') {
    throw Object.assign(new Error('Cette devise n’est pas encore prise en charge pour les paiements et retraits TEKO.'), {
      status: 400,
      code: 'PAYMENT_CURRENCY_UNSUPPORTED',
    });
  }
  const operator = country.operators.find((item) => item.id === String(operatorId || '').toLowerCase());
  if (!operator || operator.status === 'inactive' || operator.status === 'setup') {
    throw Object.assign(new Error('Cet opérateur n’est pas disponible.'), {
      status: 400,
      code: 'PAYMENT_OPERATOR_UNAVAILABLE',
    });
  }
  if (operator.status === 'maintenance') {
    throw Object.assign(new Error('Cet opérateur est temporairement en maintenance.'), {
      status: 503,
      code: 'PAYMENT_OPERATOR_MAINTENANCE',
    });
  }
  const acceptsFlow = flow === 'withdrawal' ? operator.acceptsWithdrawal : operator.acceptsPayment;
  if (!acceptsFlow) {
    throw Object.assign(new Error('Cet opérateur n’accepte pas cette opération.'), {
      status: 400,
      code: 'PAYMENT_OPERATOR_FLOW_UNAVAILABLE',
    });
  }
  return { country, operator };
}

function assertAmountLimits(amount, operator, flow) {
  const value = Number(amount);
  const minimum = flow === 'withdrawal' ? operator.minWithdrawalXof : operator.minPaymentXof;
  const maximum = flow === 'withdrawal' ? operator.maxWithdrawalXof : operator.maxPaymentXof;
  if (minimum !== null && minimum !== undefined && value < minimum) {
    throw Object.assign(new Error(`Le montant minimum accepté est de ${Number(minimum).toLocaleString('fr-FR')} FCFA.`), {
      status: 400,
      code: 'PAYMENT_AMOUNT_BELOW_MINIMUM',
    });
  }
  if (maximum !== null && maximum !== undefined && value > maximum) {
    throw Object.assign(new Error(`Le montant maximum accepté est de ${Number(maximum).toLocaleString('fr-FR')} FCFA.`), {
      status: 400,
      code: 'PAYMENT_AMOUNT_ABOVE_MAXIMUM',
    });
  }
}

module.exports = {
  assertAmountLimits,
  findUsablePaymentOperator,
  findPaymentCountry,
  getDefaultPaymentConfig,
  normalizePaymentConfig,
  publicPaymentConfig,
  readPaymentConfig,
};
