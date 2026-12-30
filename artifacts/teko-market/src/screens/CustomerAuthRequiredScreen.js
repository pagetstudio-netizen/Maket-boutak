import React, { useEffect } from 'react';

export default function CustomerAuthRequiredScreen({ navigation, route, target }) {
  useEffect(() => {
    const rootNavigation = navigation.getParent?.() || navigation;
    rootNavigation.navigate('Login', {
      returnTo: target,
      returnParams: route?.params || null,
    });
  }, [navigation, route?.params, target]);
  return null;
}
