require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name = 'TekoAppIcon'
  s.version = package['version']
  s.summary = 'TEKO native app icon switching module'
  s.description = 'Applies administrator-selected launcher icons already included in a TEKO native build.'
  s.license = { :type => 'MIT' }
  s.author = 'TEKO'
  s.homepage = 'https://myteko.me'
  s.platforms = { :ios => '15.1' }
  s.swift_version = '5.9'
  s.source = { :git => 'https://myteko.me' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
  s.source_files = '*.{h,m,mm,swift}'
end
