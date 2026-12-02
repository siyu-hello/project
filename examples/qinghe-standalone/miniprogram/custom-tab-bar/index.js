Component({
  data:{selected:0,tabs:[{path:'/pages/home/index',name:'发现',icon:'discover'},{path:'/pages/shop/index',name:'好物',icon:'bag'},{path:'/pages/records/index',name:'足迹',icon:'foot'},{path:'/pages/me/index',name:'我的',icon:'person'}]},
  methods:{switchTab(e){wx.switchTab({url:this.data.tabs[e.currentTarget.dataset.index].path});}}
});
