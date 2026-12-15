import React, { createContext, useContext } from 'react';

const ClientTabScrollContext = createContext(() => {});

export const ClientTabScrollProvider = ClientTabScrollContext.Provider;
export const useClientTabScroll = () => useContext(ClientTabScrollContext);
